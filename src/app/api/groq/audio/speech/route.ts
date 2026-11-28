import { NextResponse } from "next/server";
import { ORPHEUS_VOICES } from "@/lib/models";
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
    const body = await request.json();
    const model = String(body?.model || "canopylabs/orpheus-v1-english").trim();
    const input = typeof body?.input === "string" ? body.input.trim() : "";

    if (!input) {
      return NextResponse.json(
        { error: "Enter text to synthesize.", code: "bad_request" },
        { status: 400 }
      );
    }

    const isArabic = model.toLowerCase().includes("arabic");
    const validVoices = isArabic
      ? ORPHEUS_VOICES.arabic.map((v) => v.id)
      : ORPHEUS_VOICES.english.map((v) => v.id);

    const requestedVoice = String(body?.voice || "").trim();
    const voice = validVoices.includes(requestedVoice as never)
      ? requestedVoice
      : validVoices[0];

    // Orpheus models require wav response_format on Groq
    const responseFormat = "wav";

    const upstream = await fetch("https://api.groq.com/openai/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input,
        voice,
        response_format: responseFormat,
      }),
      signal: request.signal,
    });

    if (!upstream.ok) {
      return mapGroqErrorResponse(upstream);
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new Response(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Speech request cancelled.", code: "aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Speech synthesis failed.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
