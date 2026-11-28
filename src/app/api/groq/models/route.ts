import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_GROQ_MODELS, categorizeModel } from "@/lib/default-models";
import { GroqModel } from "@/types/groq";

export async function GET(request: NextRequest) {
  const apiKey = request.headers.get("x-groq-api-key") || process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return NextResponse.json(
      { 
        error: "No Groq API Key provided. Enter your API key (gsk_...) in the BYOK settings to load live models.",
        fallbackModels: DEFAULT_GROQ_MODELS 
      },
      { status: 401 }
    );
  }

  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const message = errData?.error?.message || `Groq API responded with status ${res.status}`;
      return NextResponse.json(
        { 
          error: message, 
          status: res.status,
          fallbackModels: DEFAULT_GROQ_MODELS 
        }, 
        { status: res.status }
      );
    }

    const data = await res.json();
    const rawList: { id: string; [key: string]: unknown }[] = data.data || [];

    const DECOMMISSIONED_KEYWORDS = [
      "compound",
      "deepseek-r1-distill-llama-70b",
      "llama-3.1-70b-versatile",
      "llama3-70b-8192",
      "llama3-8b-8192",
      "mixtral-8x7b",
      "qwen-qwq-32b",
      "gemma2-9b-it",
      "gemma-7b-it",
      "llama-3.2-11b-vision-preview",
      "llama-3.2-90b-vision-preview",
      "llama-3.3-70b-versatile",
    ];

    // Filter out decommissioned or deprecated models strictly
    const filtered = rawList.filter((m) => {
      const id = m.id.toLowerCase();
      return !DECOMMISSIONED_KEYWORDS.some((kw) => id === kw || id.includes(kw));
    });

    // Merge live models with known metadata
    const enrichedModels: GroqModel[] = filtered.map((m) => {
      const defaultInfo = DEFAULT_GROQ_MODELS.find((d) => d.id === m.id);
      return {
        id: m.id,
        owned_by: (m.owned_by as string) || "groq",
        active: (m.active as boolean) ?? true,
        category: defaultInfo?.category || categorizeModel(m.id),
        context_window: (m.context_window as number) || defaultInfo?.context_window || 8192,
        max_output_tokens: (m.max_output_tokens as number) || defaultInfo?.max_output_tokens || 4096,
        description: defaultInfo?.description || `Groq LPU accelerated model: ${m.id}`,
        speed_estimate: defaultInfo?.speed_estimate || "~500 tok/s",
      };
    });

    return NextResponse.json({
      models: enrichedModels.length > 0 ? enrichedModels : DEFAULT_GROQ_MODELS,
      count: enrichedModels.length > 0 ? enrichedModels.length : DEFAULT_GROQ_MODELS.length,
      source: "live_groq_api",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to connect to Groq API";
    return NextResponse.json(
      { 
        error: message, 
        fallbackModels: DEFAULT_GROQ_MODELS 
      },
      { status: 500 }
    );
  }
}
