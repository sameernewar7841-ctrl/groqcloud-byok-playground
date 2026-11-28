import { NextResponse } from "next/server";
import { getModelCapabilities } from "@/lib/models";
import {
  getApiKeyFromRequest,
  mapGroqErrorResponse,
  proxySseStream,
  unauthorizedKeyResponse,
} from "@/lib/groq-server";

export async function POST(request: Request) {
  const apiKey = getApiKeyFromRequest(request);
  if (!apiKey) {
    return unauthorizedKeyResponse();
  }

  try {
    const body = await request.json();
    const model = String(body?.model || "openai/gpt-oss-20b").trim();
    const caps = getModelCapabilities(model);
    const messages = Array.isArray(body?.messages) ? body.messages : [];

    if (messages.length === 0) {
      return NextResponse.json(
        { error: "At least one message is required.", code: "bad_request" },
        { status: 400 }
      );
    }

    const stream = body?.stream !== false;
    const rawMaxTokens =
      body?.max_completion_tokens ?? body?.max_tokens ?? 2048;
    const maxCompletionTokens = Math.min(
      Math.max(1, Number(rawMaxTokens) || 2048),
      caps.maxOutputTokens
    );

    const payload: Record<string, unknown> = {
      model,
      messages,
      temperature:
        body?.temperature !== undefined ? Number(body.temperature) : 0.7,
      max_completion_tokens: maxCompletionTokens,
      top_p: body?.top_p !== undefined ? Number(body.top_p) : 1,
      stream,
    };

    if (Array.isArray(body?.stop) && body.stop.length > 0) {
      payload.stop = body.stop;
    }

    if (
      body?.seed !== undefined &&
      body.seed !== null &&
      !Number.isNaN(Number(body.seed))
    ) {
      payload.seed = Number(body.seed);
    }

    if (
      body?.service_tier &&
      body.service_tier !== "on_demand" &&
      caps.supportsServiceTier
    ) {
      payload.service_tier = body.service_tier;
    }

    if (caps.supportsReasoning) {
      if (
        body?.reasoning_effort &&
        caps.reasoningEfforts.includes(body.reasoning_effort)
      ) {
        payload.reasoning_effort = body.reasoning_effort;
      }
      if (caps.supportsReasoningFormat && body?.reasoning_format) {
        payload.reasoning_format = body.reasoning_format;
      }
    }

    if (body?.response_format) {
      payload.response_format = body.response_format;
    }

    // Collect custom function tools and GPT-OSS built-in tools
    const tools: unknown[] = Array.isArray(body?.tools) ? [...body.tools] : [];
    const hasToolType = (t: string) =>
      tools.some(
        (item) =>
          typeof item === "object" &&
          item !== null &&
          (item as { type?: string }).type === t
      );

    if (body?.browser_search && caps.supportsBuiltInTools && !hasToolType("browser_search")) {
      tools.push({ type: "browser_search" });
    }
    if (body?.code_interpreter && caps.supportsBuiltInTools && !hasToolType("code_interpreter")) {
      tools.push({ type: "code_interpreter" });
    }

    if (tools.length > 0) {
      payload.tools = tools;
      payload.tool_choice = body?.tool_choice || "auto";
      if (body?.parallel_tool_calls !== undefined) {
        payload.parallel_tool_calls = Boolean(body.parallel_tool_calls);
      }
    }

    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: request.signal,
    });

    if (!upstream.ok) {
      return mapGroqErrorResponse(upstream);
    }

    if (stream) {
      return proxySseStream(upstream, request.signal);
    }

    const data = await upstream.json();
    return NextResponse.json(data);
  } catch (err) {
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Stream stopped.", code: "aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to complete chat request.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
