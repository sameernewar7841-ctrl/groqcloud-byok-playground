import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json({ error: "No Groq API Key provided" }, { status: 401 });
  }

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/batches?limit=20", {
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      cache: "no-store",
    });

    const data = await groqRes.json();
    if (!groqRes.ok) {
      return NextResponse.json({ error: data.error?.message || "Failed to list batches" }, { status: groqRes.status });
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to fetch batches" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json({ error: "No Groq API Key provided" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      input_file_id,
      endpoint = "/v1/chat/completions",
      completion_window = "24h",
      metadata,
    } = body;

    if (!input_file_id) {
      return NextResponse.json({ error: "Missing required parameter: input_file_id" }, { status: 400 });
    }

    const groqRes = await fetch("https://api.groq.com/openai/v1/batches", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input_file_id,
        endpoint,
        completion_window,
        metadata,
      }),
    });

    const data = await groqRes.json();
    if (!groqRes.ok) {
      return NextResponse.json({ error: data.error?.message || "Failed to create batch" }, { status: groqRes.status });
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Batch creation failed" }, { status: 500 });
  }
}
