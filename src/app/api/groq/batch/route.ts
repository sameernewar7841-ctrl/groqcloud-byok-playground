import { NextRequest, NextResponse } from "next/server";
import { BatchItem } from "@/types/groq";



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
    const { action, jsonlContent, testRunCount = 3 } = body;

    if (!jsonlContent || typeof jsonlContent !== "string") {
      return NextResponse.json({ error: "Missing or invalid jsonlContent" }, { status: 400 });
    }

    // Parse and validate each line
    const lines = jsonlContent.split("\n").map((l) => l.trim()).filter(Boolean);
    const validItems: BatchItem[] = [];
    const parseErrors: { line: number; error: string }[] = [];

    lines.forEach((line, idx) => {
      try {
        const parsed = JSON.parse(line);
        if (!parsed.custom_id) {
          parseErrors.push({ line: idx + 1, error: "Missing custom_id" });
        } else if (!parsed.body || !parsed.body.model || !parsed.body.messages) {
          parseErrors.push({ line: idx + 1, error: "Invalid batch body: model and messages required" });
        } else {
          validItems.push(parsed as BatchItem);
        }
      } catch (e: unknown) {
        parseErrors.push({ line: idx + 1, error: e instanceof Error ? e.message : "JSON syntax error" });
      }
    });

    if (parseErrors.length > 0 && validItems.length === 0) {
      return NextResponse.json({
        valid: false,
        totalLines: lines.length,
        errors: parseErrors,
      }, { status: 400 });
    }

    // Estimate tokens and costs
    let estimatedPromptTokens = 0;
    let estimatedCompletionTokens = 0;

    validItems.forEach((item) => {
      const msgs = Array.isArray(item.body.messages) ? item.body.messages : [];
      const charCount = msgs.reduce((acc: number, m: any) => acc + (m.content?.length || 0), 0);
      const promptTok = Math.ceil(charCount / 4);
      const compTok = Number(item.body.max_tokens) || 512;
      estimatedPromptTokens += promptTok;
      estimatedCompletionTokens += compTok;
    });

    // Approximate cost (based on Llama 3.3 70B: $0.59 / 1M prompt, $0.79 / 1M completion)
    const onDemandCost = (estimatedPromptTokens * 0.00000059) + (estimatedCompletionTokens * 0.00000079);
    const batchCost = onDemandCost * 0.50; // 50% discount for non-realtime batch jobs

    if (action === "test_run") {
      // Execute a small sample (up to testRunCount) sequentially to verify live execution
      const sample = validItems.slice(0, testRunCount);
      const results = [];

      for (const item of sample) {
        const itemStart = Date.now();
        const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: item.body.model,
            messages: item.body.messages,
            temperature: item.body.temperature ?? 0.7,
            max_completion_tokens: item.body.max_tokens ?? 256,
            stream: false,
          }),
        });

        const latencyMs = Date.now() - itemStart;

        if (groqRes.ok) {
          const resData = await groqRes.json();
          results.push({
            custom_id: item.custom_id,
            status_code: 200,
            latencyMs,
            tokensPerSecond: resData.usage?.completion_tokens ? Math.round(resData.usage.completion_tokens / (latencyMs / 1000)) : 0,
            response: resData.choices?.[0]?.message?.content || "",
            usage: resData.usage,
          });
        } else {
          const err = await groqRes.json().catch(() => ({}));
          results.push({
            custom_id: item.custom_id,
            status_code: groqRes.status,
            latencyMs,
            error: err?.error?.message || "Execution error",
          });
        }
      }

      return NextResponse.json({
        valid: true,
        totalItems: validItems.length,
        errors: parseErrors,
        sampleExecuted: results.length,
        sampleResults: results,
        metrics: {
          estimatedPromptTokens,
          estimatedCompletionTokens,
          onDemandCostEstimate: onDemandCost.toFixed(5),
          batchCostEstimate: batchCost.toFixed(5),
          savingsPercent: "50%",
        },
      });
    }

    return NextResponse.json({
      valid: true,
      totalItems: validItems.length,
      errors: parseErrors,
      metrics: {
        estimatedPromptTokens,
        estimatedCompletionTokens,
        onDemandCostEstimate: onDemandCost.toFixed(5),
        batchCostEstimate: batchCost.toFixed(5),
        savingsPercent: "50%",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Batch validation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
