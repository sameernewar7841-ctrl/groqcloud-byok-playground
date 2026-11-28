import { NextRequest, NextResponse } from "next/server";



export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { error: "No Groq API Key provided. Enter your API key (gsk_...) in the BYOK settings." },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const mode = (formData.get("mode") as string) || "transcribe"; // "transcribe" | "translate"
    const model = (formData.get("model") as string) || "whisper-large-v3-turbo";
    const language = formData.get("language") as string | null;
    const responseFormat = (formData.get("response_format") as string) || "verbose_json";
    const prompt = formData.get("prompt") as string | null;
    const temperature = formData.get("temperature") as string | null;

    if (!file) {
      return NextResponse.json({ error: "No audio file provided in request" }, { status: 400 });
    }

    const endpoint = mode === "translate" 
      ? "https://api.groq.com/openai/v1/audio/translations" 
      : "https://api.groq.com/openai/v1/audio/transcriptions";

    const groqFormData = new FormData();
    groqFormData.append("file", file);
    groqFormData.append("model", model);
    groqFormData.append("response_format", responseFormat);

    if (prompt) groqFormData.append("prompt", prompt);
    if (temperature) groqFormData.append("temperature", temperature);
    if (language && mode !== "translate") groqFormData.append("language", language);

    const startTime = Date.now();

    const groqRes = await fetch(endpoint, {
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
        { error: errJson?.error?.message || `Groq Whisper audio error: status ${groqRes.status}` },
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
    const message = err instanceof Error ? err.message : "Audio processing failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
