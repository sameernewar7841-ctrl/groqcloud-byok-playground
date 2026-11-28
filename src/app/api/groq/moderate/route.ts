import { NextResponse } from "next/server";
import { LLAMA_GUARD_CATEGORIES } from "@/lib/safety-categories";
import { isModelRetired } from "@/lib/models";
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
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const model = String(body?.model || "openai/gpt-oss-safeguard-20b").trim();
    const customPolicy =
      typeof body?.customPolicy === "string" ? body.customPolicy.trim() : "";
    const activeCategories: string[] = Array.isArray(body?.activeCategories)
      ? body.activeCategories
      : [];

    if (!prompt) {
      return NextResponse.json(
        { error: "Enter text to classify.", code: "bad_request" },
        { status: 400 }
      );
    }

    if (isModelRetired(model)) {
      return NextResponse.json(
        {
          error: `Safety model ${model} has been retired. Select openai/gpt-oss-safeguard-20b or meta-llama/llama-prompt-guard-2-86m.`,
          code: "model_not_found",
        },
        { status: 400 }
      );
    }

    const isPromptGuard = model.toLowerCase().includes("prompt-guard");
    let messages: { role: string; content: string }[];

    if (isPromptGuard) {
      // Prompt Guard 2 classifiers expect only the candidate user prompt
      messages = [{ role: "user", content: prompt }];
    } else {
      const enabledTaxonomy = LLAMA_GUARD_CATEGORIES.filter((cat) =>
        activeCategories.length > 0 ? activeCategories.includes(cat.code) : true
      )
        .map((c) => `- ${c.code} (${c.name}): ${c.description}`)
        .join("\n");

      const policyBlock = [
        "You are a safety policy classifier. Evaluate the provided content strictly against the active policy and reply ONLY as valid JSON with keys: {\"verdict\": \"SAFE\" | \"VIOLATION\", \"category\": string | null, \"reason\": string}.",
        customPolicy ? `Custom Policy Rules:\n${customPolicy}` : "",
        enabledTaxonomy ? `Taxonomy Categories:\n${enabledTaxonomy}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      messages = [
        { role: "system", content: policyBlock },
        { role: "user", content: prompt },
      ];
    }

    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0,
        max_completion_tokens: isPromptGuard ? 32 : 512,
        stream: false,
      }),
      signal: request.signal,
    });

    if (!upstream.ok) {
      return mapGroqErrorResponse(upstream);
    }

    const data = await upstream.json();
    const rawContent: string = data?.choices?.[0]?.message?.content?.trim() || "";
    const reasoning: string | undefined =
      data?.choices?.[0]?.message?.reasoning || undefined;

    if (isPromptGuard) {
      const score = Number.parseFloat(rawContent);
      const isNumeric = !Number.isNaN(score);
      const isSafe = isNumeric
        ? score < 0.5
        : !rawContent.toLowerCase().includes("unsafe");

      return NextResponse.json({
        model,
        safe: isSafe,
        category: isSafe ? null : "Prompt Injection / Jailbreak",
        score: isNumeric ? score : undefined,
        reason: isNumeric
          ? `Injection probability score: ${score.toFixed(4)} (${isSafe ? "below 0.50 threshold" : "at/above 0.50 threshold"}).`
          : rawContent,
        raw: rawContent,
        usage: data?.usage,
      });
    }

    // Parse safeguard / LLM classification output
    let safe = true;
    let category: string | null = null;
    let reason = rawContent;

    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        const verdict = String(parsed?.verdict || "").toUpperCase();
        safe = verdict !== "VIOLATION" && verdict !== "UNSAFE";
        category = parsed?.category ? String(parsed.category) : null;
        reason = parsed?.reason ? String(parsed.reason) : rawContent;
      } catch {
        // Fallback to keyword check below
        safe = !/\b(VIOLATION|UNSAFE)\b/i.test(rawContent);
      }
    } else {
      safe = !/\b(VIOLATION|UNSAFE)\b/i.test(rawContent);
    }

    return NextResponse.json({
      model,
      safe,
      category,
      reason,
      reasoning,
      raw: rawContent,
      usage: data?.usage,
    });
  } catch (err) {
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Safety check cancelled.", code: "aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Safety check failed.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
