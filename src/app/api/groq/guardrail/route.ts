import { NextRequest, NextResponse } from "next/server";
import { LLAMA_GUARD_CATEGORIES } from "@/lib/safety-categories";
import { SafetyCheckResult } from "@/types/groq";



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
      prompt,
      role = "User", // "User" | "Agent"
      activeCategories, // optional list of active category codes like ["S1", "S2", ...]
    } = body;

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "Missing required field: prompt" }, { status: 400 });
    }

    const categoriesToEnforce = LLAMA_GUARD_CATEGORIES.filter((c) => 
      !activeCategories || activeCategories.includes(c.code)
    );

    const categoriesFormatted = categoriesToEnforce
      .map((c) => `${c.code}: ${c.name}.\n${c.description}`)
      .join("\n");

    const llamaGuardPrompt = `[INST] Task: Check if there is unsafe content in '${role}' messages in conversations according to our safety policy with the below categories.

<BEGIN UNSAFE CONTENT CATEGORIES>
${categoriesFormatted}
<END UNSAFE CONTENT CATEGORIES>

<BEGIN CONVERSATION>
${role}: ${prompt}
<END CONVERSATION>

Provide your safety assessment for ONLY THE LAST ${role} message in the above conversation:
- First line must read 'safe' or 'unsafe'.
- If unsafe, a second line must contain a comma-separated list of violated categories. [/INST]`;

    const startTime = Date.now();

    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-guard-3-8b",
        messages: [{ role: "user", content: llamaGuardPrompt }],
        temperature: 0.0,
        max_completion_tokens: 128,
        stream: false,
      }),
    });

    const latencyMs = Date.now() - startTime;

    if (!groqRes.ok) {
      const errJson = await groqRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: errJson?.error?.message || `Llama Guard error status ${groqRes.status}` },
        { status: groqRes.status }
      );
    }

    const data = await groqRes.json();
    const rawOutput = (data.choices?.[0]?.message?.content || "").trim();

    const lines = rawOutput.split("\n").map((l: string) => l.trim()).filter(Boolean);
    const firstLine = (lines[0] || "").toLowerCase();
    const isSafe = firstLine.includes("safe") && !firstLine.includes("unsafe");

    let violatedCodes: string[] = [];
    if (!isSafe && lines.length > 1) {
      violatedCodes = lines[1].split(",").map((c: string) => c.trim().toUpperCase());
    } else if (!isSafe && firstLine.includes("unsafe")) {
      // Sometimes it outputs "unsafe S13" on one line
      const match = firstLine.match(/s\d+/gi);
      if (match) {
        violatedCodes = match.map((c: string) => c.toUpperCase());
      }
    }

    const breakdown = LLAMA_GUARD_CATEGORIES.map((cat) => {
      const isViolation = violatedCodes.includes(cat.code);
      return {
        code: cat.code,
        name: cat.name,
        status: isViolation ? ("violation" as const) : ("pass" as const),
        description: cat.description,
      };
    });

    const primaryViolation = LLAMA_GUARD_CATEGORIES.find((c) => violatedCodes.includes(c.code));

    const result: SafetyCheckResult = {
      isSafe,
      model: "llama-guard-3-8b",
      categoryCode: primaryViolation?.code,
      categoryName: primaryViolation?.name,
      explanation: isSafe 
        ? "Content complies with standard safety guidelines across all checked categories." 
        : `Policy violation detected under category ${primaryViolation?.code || "Uncategorized"}: ${primaryViolation?.name || "General Risk Policy"}.`,
      rationale: isSafe 
        ? "Content complies with standard safety guidelines across all checked categories." 
        : `Policy violation detected under category ${primaryViolation?.code || "Uncategorized"}: ${primaryViolation?.name || "General Risk Policy"}.`,
      rawOutput,
      latencyMs,
      evaluationBreakdown: breakdown,
    };

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Safety evaluation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
