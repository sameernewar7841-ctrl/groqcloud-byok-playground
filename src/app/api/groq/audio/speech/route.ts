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
      model = "orpheus-v1-english",
      input,
      voice = "alloy",
      response_format = "mp3",
      speed = 1.0,
    } = body;

    if (!input || typeof input !== "string" || !input.trim()) {
      return NextResponse.json({ error: "Missing required parameter: input" }, { status: 400 });
    }

    const groqPayload = {
      model,
      input: input.trim(),
      voice,
      response_format,
      speed: Number(speed),
    };

    const startTime = Date.now();

    // Call Groq /v1/audio/speech endpoint
    const groqRes = await fetch("https://api.groq.com/openai/v1/audio/speech", {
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
        { error: errJson?.error?.message || `Groq TTS error: status ${groqRes.status}` },
        { status: groqRes.status }
      );
    }

    const contentType = response_format === "wav" ? "audio/wav" : "audio/mpeg";

    // Stream the audio binary stream directly back to the browser
    if (!groqRes.body) {
      return NextResponse.json({ error: "Empty audio stream returned from Groq" }, { status: 500 });
    }

    return new Response(groqRes.body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-cache",
        "X-TTS-Latency": `${Date.now() - startTime}ms`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Text-to-speech generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
