import { NextResponse } from "next/server";
import {
  FALLBACK_GROQ_MODELS,
  categorizeModel,
  deduplicateModels,
  isModelRetired,
  isReasoningModel,
} from "@/lib/models";
import { getApiKeyFromRequest, mapGroqErrorResponse } from "@/lib/groq-server";
import { GroqModel } from "@/types/groq";

interface RawGroqModelItem {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  active?: boolean;
  context_window?: number;
  max_completion_tokens?: number;
  max_output_tokens?: number;
}

export async function GET(request: Request) {
  const apiKey = getApiKeyFromRequest(request);

  if (!apiKey) {
    return NextResponse.json({
      models: FALLBACK_GROQ_MODELS,
      count: FALLBACK_GROQ_MODELS.length,
      source: "fallback",
    });
  }

  try {
    const upstream = await fetch("https://api.groq.com/openai/v1/models", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: request.signal,
    });

    if (!upstream.ok) {
      return mapGroqErrorResponse(upstream);
    }

    const json = await upstream.json();
    const rawList: RawGroqModelItem[] = Array.isArray(json?.data) ? json.data : [];

    const filtered: GroqModel[] = deduplicateModels(
      rawList
        .filter((m) => m && typeof m.id === "string" && !isModelRetired(m.id))
        .map((m) => ({
          id: m.id,
          object: m.object,
          created: m.created,
          owned_by: m.owned_by,
          active: m.active ?? true,
          context_window: m.context_window || 131072,
          max_output_tokens: m.max_completion_tokens ?? m.max_output_tokens ?? 8192,
          max_completion_tokens: m.max_completion_tokens,
          category: categorizeModel(m.id),
          supports_reasoning: isReasoningModel(m.id),
        }))
    );

    filtered.sort((a, b) => a.id.localeCompare(b.id));

    return NextResponse.json({
      models: filtered,
      count: filtered.length,
      source: "live",
    });
  } catch (err) {
    if (request.signal.aborted) {
      return NextResponse.json({ error: "Request cancelled.", code: "aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to reach Groq API to validate key and fetch models.",
        code: "upstream_error",
      },
      { status: 502 }
    );
  }
}
