import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;
  const { id } = await params;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json({ error: "No Groq API Key provided" }, { status: 401 });
  }

  try {
    const groqRes = await fetch(`https://api.groq.com/openai/v1/files/${id}/content`, {
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
    });

    if (!groqRes.ok) {
      const err = await groqRes.json().catch(() => ({}));
      return NextResponse.json({ error: err.error?.message || "Failed to fetch file content" }, { status: groqRes.status });
    }

    const content = await groqRes.text();
    return new Response(content, {
      headers: {
        "Content-Type": "application/jsonl; charset=utf-8",
        "Content-Disposition": `attachment; filename="batch_results_${id}.jsonl"`,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Download failed" }, { status: 500 });
  }
}
