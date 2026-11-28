import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;
  const { id } = await params;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json({ error: "No Groq API Key provided" }, { status: 401 });
  }

  try {
    const groqRes = await fetch(`https://api.groq.com/openai/v1/batches/${id}/cancel`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
    });

    const data = await groqRes.json();
    if (!groqRes.ok) {
      return NextResponse.json({ error: data.error?.message || "Failed to cancel batch" }, { status: groqRes.status });
    }

    return NextResponse.json(data);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Cancel batch failed" }, { status: 500 });
  }
}
