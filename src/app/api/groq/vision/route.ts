import { NextResponse } from "next/server";
import { getModelCapabilities, isModelRetired } from "@/lib/models";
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
    const model = String(
      body?.model || "meta-llama/llama-4-scout-17b-16e-instruct"
    ).trim();

    if (isModelRetired(model)) {
      return NextResponse.json(
        {
          error: `Model ${model} has been retired on GroqCloud. Select an active multimodal model such as meta-llama/llama-4-scout-17b-16e-instruct.`,
          code: "model_not_found",
        },
        { status: 400 }
      );
    }

    const caps = getModelCapabilities(model);
    const stream = body?.stream !== false;
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";

    let messages = rawMessages;
    if (messages.length === 0) {
      if (!prompt && !imageUrl) {
        return NextResponse.json(
          { error: "Provide a prompt or an image for vision analysis.", code: "bad_request" },
          { status: 400 }
        );
      }
      const content: unknown[] = [];
      if (prompt) content.push({ type: "text", text: prompt });
      if (imageUrl) content.push({ type: "image_url", image_url: { url: imageUrl } });
      messages = [{ role: "user", content }];
    }

    const payload: Record<string, unknown> = {
      model,
      messages,
      temperature: body?.temperature !== undefined ? Number(body.temperature) : 0.4,
      max_completion_tokens: Math.min(
        Math.max(1, Number(body?.max_tokens ?? body?.max_completion_tokens ?? 2048) || 2048),
        caps.maxOutputTokens
      ),
      top_p: body?.top_p !== undefined ? Number(body.top_p) : 1,
      stream,
    };

    if (body?.response_format) {
      payload.response_format = body.response_format;
    } else if (body?.json_mode) {
      payload.response_format = { type: "json_object" };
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
        error: err instanceof Error ? err.message : "Vision request failed.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
