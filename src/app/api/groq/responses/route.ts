import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { error: "No Groq API Key provided. Enter your API key (gsk_...) in the BYOK settings." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const {
      model,
      input,
      messages,
      temperature = 0.7,
      max_output_tokens = 4096,
      stream = true,
      reasoning_effort,
      response_format,
    } = body;

    if (!model) {
      return NextResponse.json({ error: "Missing required parameter: model" }, { status: 400 });
    }

    // Adapt input or messages to Groq /v1/responses format
    const groqPayload: Record<string, unknown> = {
      model,
      input: input || messages,
      temperature: Number(temperature),
      max_output_tokens: Number(max_output_tokens),
      stream: Boolean(stream),
    };

    if (reasoning_effort && ["none", "low", "medium", "high"].includes(reasoning_effort)) {
      groqPayload.reasoning_effort = reasoning_effort;
    }

    if (response_format) {
      groqPayload.response_format = response_format;
    }

    const startTime = Date.now();

    // Proxy to Groq's /v1/responses endpoint
    let groqRes = await fetch("https://api.groq.com/openai/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(groqPayload),
    });

    // If the account does not yet have beta access to /responses, fall back gracefully to /chat/completions
    if (!groqRes.ok && (groqRes.status === 404 || groqRes.status === 400)) {
      const fallbackMessages = Array.isArray(input) 
        ? input 
        : typeof input === "string" 
        ? [{ role: "user", content: input }] 
        : messages || [];

      groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: fallbackMessages,
          temperature: Number(temperature),
          max_completion_tokens: Number(max_output_tokens),
          stream: Boolean(stream),
          stream_options: stream ? { include_usage: true } : undefined,
          ...(response_format ? { response_format } : {}),
        }),
      });
    }

    if (!groqRes.ok) {
      const errJson = await groqRes.json().catch(() => ({}));
      const errorMessage = errJson?.error?.message || `Groq Responses API error status ${groqRes.status}`;
      return NextResponse.json({ error: errorMessage, status: groqRes.status }, { status: groqRes.status });
    }

    if (!stream) {
      const data = await groqRes.json();
      const totalLatencyMs = Date.now() - startTime;
      const completionTokens = data.usage?.completion_tokens || data.usage?.output_tokens || 0;
      const promptTokens = data.usage?.prompt_tokens || data.usage?.input_tokens || 0;
      const cachedTokens = data.usage?.prompt_tokens_details?.cached_tokens || 0;
      const tokensPerSecond =
        completionTokens > 0 && totalLatencyMs > 0
          ? Math.round(completionTokens / (totalLatencyMs / 1000))
          : 0;

      return NextResponse.json({
        ...data,
        telemetry: {
          timeToFirstTokenMs: totalLatencyMs,
          totalLatencyMs,
          tokensPerSecond,
          promptTokens,
          completionTokens,
          cachedTokens,
          totalTokens: promptTokens + completionTokens,
        },
      });
    }

    const groqBody = groqRes.body;
    if (!groqBody) {
      return NextResponse.json({ error: "Empty stream body received from Groq" }, { status: 500 });
    }

    const reader = groqBody.getReader();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    let firstTokenTime: number | null = null;
    let completionTokensCount = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let cachedTokens = 0;

    const streamTransform = new ReadableStream({
      async start(controller) {
        let buffer = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) {
                controller.enqueue(encoder.encode("\n"));
                continue;
              }

              if (trimmed.startsWith("data:")) {
                const dataPayload = trimmed.slice(5).trim();

                if (dataPayload === "[DONE]") {
                  const totalLatencyMs = Date.now() - startTime;
                  const ttft = firstTokenTime ?? totalLatencyMs;
                  const finalCompletionTok = completionTokens || completionTokensCount;
                  const tokPerSec =
                    totalLatencyMs > 0 && finalCompletionTok > 0
                      ? Math.round(finalCompletionTok / (totalLatencyMs / 1000))
                      : 0;

                  const telemetryEvent = {
                    telemetry: {
                      timeToFirstTokenMs: ttft,
                      totalLatencyMs,
                      tokensPerSecond: tokPerSec,
                      promptTokens,
                      completionTokens: finalCompletionTok,
                      cachedTokens,
                      totalTokens: promptTokens + finalCompletionTok,
                    },
                  };

                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(telemetryEvent)}\n\n`)
                  );
                  controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                  continue;
                }

                try {
                  const parsed = JSON.parse(dataPayload);
                  if (firstTokenTime === null) {
                    firstTokenTime = Date.now() - startTime;
                  }

                  const delta = parsed.choices?.[0]?.delta || parsed.delta;
                  if (delta?.content || delta?.reasoning_content || delta?.text) {
                    completionTokensCount++;
                  }

                  if (parsed.usage) {
                    promptTokens = parsed.usage.prompt_tokens ?? parsed.usage.input_tokens ?? promptTokens;
                    completionTokens = parsed.usage.completion_tokens ?? parsed.usage.output_tokens ?? completionTokens;
                    if (parsed.usage.prompt_tokens_details?.cached_tokens !== undefined) {
                      cachedTokens = parsed.usage.prompt_tokens_details.cached_tokens;
                    }
                  }
                } catch {
                  // Pass raw
                }
              }

              controller.enqueue(encoder.encode(`${line}\n`));
            }
          }
        } catch (err: unknown) {
          controller.error(err);
        } finally {
          controller.close();
          reader.releaseLock();
        }
      },
    });

    return new Response(streamTransform, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Responses API execution error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
