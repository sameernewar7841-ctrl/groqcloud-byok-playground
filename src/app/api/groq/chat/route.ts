import { NextRequest, NextResponse } from "next/server";

// Hardened Vercel timeout for Fluid Compute streaming, reasoning, and tool loops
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
      messages,
      temperature = 0.7,
      max_tokens = 4096,
      top_p = 1.0,
      stream = true,
      stop,
      seed,
      service_tier = "on_demand",
      reasoning_effort,
      reasoning_format,
      response_format,
      tools,
      tool_choice,
      browser_search = false,
      code_interpreter = false,
    } = body;

    if (!model) {
      return NextResponse.json({ error: "Missing required parameter: model" }, { status: 400 });
    }
    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Missing or invalid parameter: messages" }, { status: 400 });
    }

    const modelLower = model.toLowerCase();

    if (modelLower.includes("compound")) {
      return NextResponse.json(
        { error: "Model 'compound' is deprecated. Please select 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', or 'qwen/qwen3.8-27b'." },
        { status: 400 }
      );
    }

    if (
      modelLower.includes("deepseek-r1-distill-llama-70b") ||
      modelLower.includes("qwen-qwq-32b") ||
      modelLower.includes("gemma2-9b-it") ||
      modelLower.includes("llama-3.2-11b-vision-preview") ||
      modelLower.includes("llama-3.2-90b-vision-preview")
    ) {
      return NextResponse.json(
        { error: `The model '${model}' has been decommissioned by Groq. Please select 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', or 'qwen/qwen3.8-27b'.` },
        { status: 400 }
      );
    }

    if (modelLower.includes("whisper") || modelLower.includes("orpheus")) {
      return NextResponse.json(
        { error: `The model '${model}' is an audio model (speech / transcription) and does not support chat completions. Switch to the 'Vision & Audio' tab.` },
        { status: 400 }
      );
    }

    if (modelLower.includes("prompt-guard") || modelLower.includes("llama-guard") || modelLower.includes("safeguard")) {
      return NextResponse.json(
        { error: `The model '${model}' is a safety classifier and does not support chat completions. Switch to the 'Safety & Guardrails' tab.` },
        { status: 400 }
      );
    }

    // Determine safe completion token limit
    const parsedTokens = Number(max_tokens) || 4096;
    const safeMaxTokens = Math.min(Math.max(parsedTokens, 1), 32768);

    // Build Groq payload
    const groqPayload: Record<string, unknown> = {
      model,
      messages,
      temperature: Number(temperature),
      max_completion_tokens: safeMaxTokens,
      top_p: Number(top_p),
      stream: Boolean(stream),
    };

    if (service_tier === "flex") {
      groqPayload.service_tier = "flex";
    }

    if (stream) {
      groqPayload.stream_options = { include_usage: true };
    }

    if (seed !== undefined && seed !== null && !isNaN(Number(seed))) {
      groqPayload.seed = Number(seed);
    }

    if (stop && (Array.isArray(stop) ? stop.length > 0 : typeof stop === "string")) {
      groqPayload.stop = stop;
    }

    if (reasoning_effort && ["none", "low", "medium", "high"].includes(reasoning_effort)) {
      groqPayload.reasoning_effort = reasoning_effort;
    }
    if (reasoning_format && ["raw", "parsed", "hidden"].includes(reasoning_format)) {
      groqPayload.reasoning_format = reasoning_format;
    }

    if (response_format) {
      if (response_format.type === "json_object") {
        groqPayload.response_format = { type: "json_object" };
      } else if (response_format.type === "json_schema" && response_format.json_schema) {
        groqPayload.response_format = {
          type: "json_schema",
          json_schema: {
            name: response_format.json_schema.name || "structured_output_schema",
            schema: response_format.json_schema.schema,
            strict: response_format.json_schema.strict ?? true,
          },
        };
      }
    }

    // Tool integration: Custom tools + Groq Server-Side Built-in Tools (Browser Search & Code Interpreter)
    const combinedTools = Array.isArray(tools) ? [...tools] : [];

    if (browser_search) {
      if (modelLower.includes("gpt-oss")) {
        combinedTools.push({ type: "browser_search" });
      } else {
        combinedTools.push({
          type: "function",
          function: {
            name: "browser_search",
            description: "Search the live web using Exa-powered search engine for current events, technical docs, and factual verification.",
            parameters: {
              type: "object",
              properties: {
                query: { type: "string", description: "Search query" },
                num_results: { type: "number", description: "Number of search results to return (1-5)" },
              },
              required: ["query"],
            },
          },
        });
      }
    }

    if (code_interpreter) {
      if (modelLower.includes("gpt-oss")) {
        combinedTools.push({ type: "code_interpreter" });
      } else {
        combinedTools.push({
          type: "function",
          function: {
            name: "python_interpreter",
            description: "Execute arbitrary sandboxed Python code to compute formulas, verify data, or manipulate numbers.",
            parameters: {
              type: "object",
              properties: {
                code: { type: "string", description: "Python 3 code string to execute" },
              },
              required: ["code"],
            },
          },
        });
      }
    }

    if (combinedTools.length > 0) {
      groqPayload.tools = combinedTools;
      if (tool_choice) groqPayload.tool_choice = tool_choice;
    }

    const startTime = Date.now();
    let retryCount = 0;
    const maxRetries = 3;
    let groqRes: Response | null = null;

    // Retry loop for HTTP 498 (Flex capacity_exceeded) with jittered exponential backoff
    while (retryCount <= maxRetries) {
      groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(groqPayload),
      });

      // 498 indicates Flex capacity_exceeded
      if (groqRes.status === 498 && retryCount < maxRetries) {
        retryCount++;
        const baseDelay = Math.pow(2, retryCount) * 500;
        const jitter = Math.random() * 250;
        await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
        continue;
      }
      break;
    }

    if (!groqRes || !groqRes.ok) {
      const errJson = await groqRes?.json().catch(() => ({}));
      const errorMessage =
        errJson?.error?.message ||
        `Groq API responded with status ${groqRes?.status ?? 500}${
          groqRes?.status === 498 ? " (Flex capacity exceeded after retries)" : ""
        }`;
      return NextResponse.json(
        { error: errorMessage, status: groqRes?.status ?? 500, retries: retryCount },
        { status: groqRes?.status ?? 500 }
      );
    }

    if (!stream) {
      const data = await groqRes.json();
      const totalLatencyMs = Date.now() - startTime;
      const completionTokens = data.usage?.completion_tokens || 0;
      const promptTokens = data.usage?.prompt_tokens || 0;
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
          totalTokens: data.usage?.total_tokens || promptTokens + completionTokens,
          retries: retryCount,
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
                      retries: retryCount,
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
                  if (delta?.content || delta?.reasoning_content) {
                    completionTokensCount++;
                  }

                  if (parsed.usage) {
                    promptTokens = parsed.usage.prompt_tokens ?? promptTokens;
                    completionTokens = parsed.usage.completion_tokens ?? completionTokens;
                    if (parsed.usage.prompt_tokens_details?.cached_tokens !== undefined) {
                      cachedTokens = parsed.usage.prompt_tokens_details.cached_tokens;
                    }
                  }
                } catch {
                  // Pass through raw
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
    const message = err instanceof Error ? err.message : "Internal chat execution error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
