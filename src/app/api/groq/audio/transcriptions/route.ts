import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 4.0 * 1024 * 1024; // 4.0 MB guard (Vercel hard limit is 4.5 MB)

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { error: "No Groq API Key provided. Enter your API key (gsk_...) in the BYOK settings." },
      { status: 401 }
    );
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      {
        error: `Audio upload size (${(parseInt(contentLength, 10) / (1024 * 1024)).toFixed(2)} MB) exceeds 4.0 MB limit. Please trim or compress the audio using the client-side trimmer to stay within Vercel's 4.5 MB gateway limit.`,
      },
      { status: 413 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const model = (formData.get("model") as string) || "whisper-large-v3-turbo";
    const language = formData.get("language") as string | null;
    const responseFormat = (formData.get("response_format") as string) || "verbose_json";
    const prompt = formData.get("prompt") as string | null;
    const temperature = formData.get("temperature") as string | null;
    const timestampGranularities = formData.getAll("timestamp_granularities[]");

    if (!file) {
      return NextResponse.json({ error: "No audio file provided in request" }, { status: 400 });
    }

    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        {
          error: `Audio file (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds 4.0 MB limit. Please trim the audio on the client to avoid Vercel gateway 413 errors.`,
        },
        { status: 413 }
      );
    }

    const groqFormData = new FormData();
    groqFormData.append("file", file);
    groqFormData.append("model", model);
    groqFormData.append("response_format", responseFormat);

    if (prompt) groqFormData.append("prompt", prompt);
    if (temperature) groqFormData.append("temperature", temperature);
    if (language && language.trim()) groqFormData.append("language", language.trim());

    if (timestampGranularities.length > 0) {
      timestampGranularities.forEach((g) => groqFormData.append("timestamp_granularities[]", g as string));
    } else if (responseFormat === "verbose_json") {
      groqFormData.append("timestamp_granularities[]", "word");
      groqFormData.append("timestamp_granularities[]", "segment");
    }

    const startTime = Date.now();

    const groqRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: groqFormData,
    });

    const latencyMs = Date.now() - startTime;

    if (!groqRes.ok) {
      const errJson = await groqRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: errJson?.error?.message || `Whisper error status ${groqRes.status}` },
        { status: groqRes.status }
      );
    }

    if (responseFormat === "text" || responseFormat === "srt" || responseFormat === "vtt") {
      const rawText = await groqRes.text();
      return NextResponse.json({ text: rawText, latencyMs });
    }

    const data = await groqRes.json();
    return NextResponse.json({ ...data, latencyMs });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Audio transcription failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
