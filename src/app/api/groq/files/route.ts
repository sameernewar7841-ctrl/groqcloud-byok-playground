import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { error: "No Groq API Key provided. Enter your API key in BYOK settings." },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const purpose = (formData.get("purpose") as string) || "batch";

    if (!file) {
      return NextResponse.json({ error: "Missing required file" }, { status: 400 });
    }

    const groqFormData = new FormData();
    groqFormData.append("file", file);
    groqFormData.append("purpose", purpose);

    const groqRes = await fetch("https://api.groq.com/openai/v1/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: groqFormData,
    });

    const data = await groqRes.json();
    if (!groqRes.ok) {
      return NextResponse.json({ error: data.error?.message || "File upload failed" }, { status: groqRes.status });
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "File upload failed" }, { status: 500 });
  }
}
