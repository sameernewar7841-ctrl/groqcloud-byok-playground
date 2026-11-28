import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const MAX_PAYLOAD_BYTES = 4.0 * 1024 * 1024; // 4.0 MB guard (Vercel hard limit is 4.5 MB)

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { error: "No Groq API Key provided. Enter your API key (gsk_...) in the BYOK settings." },
      { status: 401 }
    );
  }

  // Check Content-Length header against 4.0 MB guard
  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      {
        error: `Payload size (${(parseInt(contentLength, 10) / (1024 * 1024)).toFixed(2)} MB) exceeds 4.0 MB limit. To avoid Vercel 4.5 MB FUNCTION_PAYLOAD_TOO_LARGE gateway errors, please provide an external Image URL instead of large base64 data.`,
      },
      { status: 413 }
    );
  }

  try {
    const rawText = await request.text();
    if (rawText.length > MAX_PAYLOAD_BYTES) {
      return NextResponse.json(
        {
          error: `Payload body exceeds 4.0 MB limit. Please provide an external Image URL instead of base64 data to stay within Vercel serverless limits.`,
        },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText);
    const {
      model = "llama-3.2-11b-vision-preview",
      prompt,
      imageUrl,
      messages: inputMessages,
      temperature = 0.5,
      max_tokens = 2048,
      json_mode = false,
      tools,
      tool_choice,
    } = body;

    let finalMessages: any[] = [];

    if (inputMessages && Array.isArray(inputMessages) && inputMessages.length > 0) {
      finalMessages = inputMessages;
    } else {
      if (!imageUrl) {
        return NextResponse.json({ error: "Missing required parameter: imageUrl" }, { status: 400 });
      }

      finalMessages = [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt || "Analyze this image in detail.",
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl,
              },
            },
          ],
        },
      ];
    }

    const startTime = Date.now();

    const groqPayload: Record<string, unknown> = {
      model,
      messages: finalMessages,
      temperature: Number(temperature),
      max_completion_tokens: Number(max_tokens),
      stream: true,
      stream_options: { include_usage: true },
    };

    if (json_mode) {
      groqPayload.response_format = { type: "json_object" };
    }

    if (tools && Array.isArray(tools) && tools.length > 0) {
      groqPayload.tools = tools;
      if (tool_choice) groqPayload.tool_choice = tool_choice;
    }

    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(groqPayload),
    });

    if (!groqRes.ok) {
      const errJson = await groqRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: errJson?.error?.message || `Groq vision error status ${groqRes.status}` },
        { status: groqRes.status }
      );
    }

    const groqBody = groqRes.body;
    if (!groqBody) {
      return NextResponse.json({ error: "Empty stream body from Groq Vision" }, { status: 500 });
    }

    const reader = groqBody.getReader();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    let firstTokenTime: number | null = null;
    let completionTokensCount = 0;
    let promptTokens = 0;
    let completionTokens = 0;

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
                  const finalCompTok = completionTokens || completionTokensCount;
                  const tokPerSec =
                    totalLatencyMs > 0 && finalCompTok > 0
                      ? Math.round(finalCompTok / (totalLatencyMs / 1000))
                      : 0;

                  const telemetryEvent = {
                    telemetry: {
                      timeToFirstTokenMs: ttft,
                      totalLatencyMs,
                      tokensPerSecond: tokPerSec,
                      promptTokens,
                      completionTokens: finalCompTok,
                      totalTokens: promptTokens + finalCompTok,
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

                  const delta = parsed.choices?.[0]?.delta;
                  if (delta?.content) {
                    completionTokensCount++;
                  }

                  if (parsed.usage) {
                    promptTokens = parsed.usage.prompt_tokens ?? promptTokens;
                    completionTokens = parsed.usage.completion_tokens ?? completionTokens;
                  }
                } catch {
                  // Ignore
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
    const message = err instanceof Error ? err.message : "Vision processing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
