import { NextResponse } from "next/server";
import {
  getApiKeyFromRequest,
  mapGroqErrorResponse,
  unauthorizedKeyResponse,
} from "@/lib/groq-server";

export async function POST(request: Request) {
  const apiKey = getApiKeyFromRequest(request);
  if (!apiKey) {
    return unauthorizedKeyResponse();
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get("file");
    const url = incoming.get("url");

    if (!file && !url) {
      return NextResponse.json(
        { error: "Provide an audio file or audio URL to transcribe.", code: "bad_request" },
        { status: 400 }
      );
    }

    const outgoing = new FormData();
    if (file instanceof Blob) {
      outgoing.append("file", file, (file as File).name || "audio.webm");
    } else if (typeof url === "string" && url.trim()) {
      outgoing.append("url", url.trim());
    }

    const model = String(incoming.get("model") || "whisper-large-v3-turbo").trim();
    outgoing.append("model", model);

    const responseFormat = incoming.get("response_format");
    if (typeof responseFormat === "string" && responseFormat) {
      outgoing.append("response_format", responseFormat);
    }
    const language = incoming.get("language");
    if (typeof language === "string" && language.trim()) {
      outgoing.append("language", language.trim());
    }
    const prompt = incoming.get("prompt");
    if (typeof prompt === "string" && prompt.trim()) {
      outgoing.append("prompt", prompt.trim());
    }
    const temperature = incoming.get("temperature");
    if (typeof temperature === "string" && temperature) {
      outgoing.append("temperature", temperature);
    }

    const granularities = incoming.getAll("timestamp_granularities[]");
    for (const g of granularities) {
      if (typeof g === "string" && g) {
        outgoing.append("timestamp_granularities[]", g);
      }
    }

    const upstream = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: outgoing,
      signal: request.signal,
    });

    if (!upstream.ok) {
      return mapGroqErrorResponse(upstream);
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await upstream.json();
      return NextResponse.json(data);
    }

    const text = await upstream.text();
    return NextResponse.json({ text });
  } catch (err) {
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Transcription cancelled.", code: "aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Audio transcription failed.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
