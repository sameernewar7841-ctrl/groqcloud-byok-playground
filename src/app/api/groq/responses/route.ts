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
    const stream = body?.stream !== false;

    const input = body?.input ?? body?.messages;
    if (!input || (Array.isArray(input) && input.length === 0)) {
      return NextResponse.json(
        { error: "Input messages or prompt are required.", code: "bad_request" },
        { status: 400 }
      );
    }

    const rawMaxTokens = body?.max_output_tokens ?? body?.max_tokens ?? 2048;
    const maxOutputTokens = Math.min(
      Math.max(1, Number(rawMaxTokens) || 2048),
      caps.maxOutputTokens
    );

    const payload: Record<string, unknown> = {
      model,
      input,
      temperature:
        body?.temperature !== undefined ? Number(body.temperature) : 0.7,
      max_output_tokens: maxOutputTokens,
      top_p: body?.top_p !== undefined ? Number(body.top_p) : 1,
      stream,
    };

    if (caps.supportsReasoning) {
      const requestedEffort = body?.reasoning?.effort ?? body?.reasoning_effort;
      if (requestedEffort && caps.reasoningEfforts.includes(requestedEffort)) {
        payload.reasoning = { effort: requestedEffort };
      }
    }

    if (body?.text) {
      payload.text = body.text;
    }

    if (Array.isArray(body?.tools) && body.tools.length > 0) {
      payload.tools = body.tools;
    }

    const upstream = await fetch("https://api.groq.com/openai/v1/responses", {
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
        error: err instanceof Error ? err.message : "Failed to complete responses request.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
