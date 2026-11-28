import { GroqModel, ModelCapabilities, ReasoningEffort } from "@/types/groq";

export const RETIRED_MODEL_PATTERNS = [
  "deepseek-r1-distill-llama-70b",
  "qwen-qwq-32b",
  "gemma2-9b-it",
  "gemma-7b-it",
  "llama-3.2-11b-vision-preview",
  "llama-3.2-90b-vision-preview",
  "llama-3.1-70b-versatile",
  "llama3-70b-8192",
  "llama3-8b-8192",
  "mixtral-8x7b",
  "compound-beta",
  "llama-guard-3-8b",
  "playai-tts",
];

// Active baseline fallback catalog when disconnected.
// Once connected, live `/v1/models` replaces this list.
export const FALLBACK_GROQ_MODELS: GroqModel[] = [
  {
    id: "openai/gpt-oss-20b",
    category: "reasoning",
    context_window: 131072,
    max_output_tokens: 65536,
    supports_reasoning: true,
    description: "OpenAI GPT-OSS 20B — fast reasoning with native Browser Search & Code Interpreter.",
  },
  {
    id: "openai/gpt-oss-120b",
    category: "reasoning",
    context_window: 131072,
    max_output_tokens: 65536,
    supports_reasoning: true,
    description: "OpenAI GPT-OSS 120B — frontier open-weights reasoning with native built-in tools.",
  },
  {
    id: "qwen/qwen3.8-27b",
    category: "reasoning",
    context_window: 131072,
    max_output_tokens: 32768,
    supports_reasoning: true,
    description: "Qwen 3.8 27B — multimodal vision & reasoning model.",
  },
  {
    id: "qwen/qwen3-32b",
    category: "reasoning",
    context_window: 131072,
    max_output_tokens: 40960,
    supports_reasoning: true,
    description: "Qwen 3 32B — general reasoning and structured outputs.",
  },
  {
    id: "meta-llama/llama-4-scout-17b-16e-instruct",
    category: "vision",
    context_window: 131072,
    max_output_tokens: 8192,
    supports_reasoning: false,
    description: "Llama 4 Scout 17B — fast multimodal chat, vision, and strict JSON schema.",
  },
  {
    id: "meta-llama/llama-4-maverick-17b-128e-instruct",
    category: "vision",
    context_window: 131072,
    max_output_tokens: 8192,
    supports_reasoning: false,
    description: "Llama 4 Maverick 17B — multimodal mixture-of-experts chat and vision.",
  },
  {
    id: "llama-3.1-8b-instant",
    category: "production",
    context_window: 131072,
    max_output_tokens: 8192,
    supports_reasoning: false,
    description: "Llama 3.1 8B Instant — low-latency general text completions.",
  },
  {
    id: "llama-3.3-70b-versatile",
    category: "production",
    context_window: 131072,
    max_output_tokens: 32768,
    supports_reasoning: false,
    description: "Llama 3.3 70B Versatile — general instruction and tool calling.",
  },
  {
    id: "moonshotai/kimi-k2-instruct",
    category: "production",
    context_window: 131072,
    max_output_tokens: 16384,
    supports_reasoning: false,
    description: "Moonshot Kimi K2 — coding, agentic tools, and structured outputs.",
  },
  {
    id: "whisper-large-v3-turbo",
    category: "audio",
    context_window: 1500,
    max_output_tokens: 1500,
    supports_reasoning: false,
    description: "Whisper Large v3 Turbo — fast speech-to-text transcription.",
  },
  {
    id: "whisper-large-v3",
    category: "audio",
    context_window: 1500,
    max_output_tokens: 1500,
    supports_reasoning: false,
    description: "Whisper Large v3 — multilingual speech transcription and English translation.",
  },
  {
    id: "canopylabs/orpheus-v1-english",
    category: "audio",
    context_window: 2048,
    max_output_tokens: 2048,
    supports_reasoning: false,
    description: "Orpheus v1 English — expressive TTS supporting bracketed vocal directions.",
  },
  {
    id: "canopylabs/orpheus-arabic-saudi",
    category: "audio",
    context_window: 2048,
    max_output_tokens: 2048,
    supports_reasoning: false,
    description: "Orpheus Arabic (Saudi) — expressive Saudi dialect TTS.",
  },
  {
    id: "openai/gpt-oss-safeguard-20b",
    category: "safety",
    context_window: 131072,
    max_output_tokens: 8192,
    supports_reasoning: true,
    description: "GPT-OSS Safeguard 20B — custom policy-following safety classification.",
  },
  {
    id: "meta-llama/llama-prompt-guard-2-86m",
    category: "safety",
    context_window: 512,
    max_output_tokens: 512,
    supports_reasoning: false,
    description: "Llama Prompt Guard 2 86M — prompt injection and jailbreak classifier.",
  },
  {
    id: "meta-llama/llama-prompt-guard-2-22m",
    category: "safety",
    context_window: 512,
    max_output_tokens: 512,
    supports_reasoning: false,
    description: "Llama Prompt Guard 2 22M — lightweight prompt safety classifier.",
  },
];

export function isModelRetired(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return RETIRED_MODEL_PATTERNS.some((p) => id === p || id.includes(p));
}

export function isChatModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (id.includes("whisper")) return false;
  if (id.includes("orpheus")) return false;
  if (id.includes("playai")) return false;
  if (id.includes("prompt-guard")) return false;
  if (id.includes("llama-guard")) return false;
  if (id.includes("safeguard")) return false;
  return true;
}

export function isAudioSttModel(modelId: string): boolean {
  return modelId.toLowerCase().includes("whisper");
}

export function isAudioTtsModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return id.includes("orpheus") || id.includes("playai-tts");
}

export function isSafetyModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return (
    id.includes("prompt-guard") ||
    id.includes("llama-guard") ||
    id.includes("safeguard")
  );
}

export function isVisionModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (isRetiredVisionPreview(id)) return false;
  return (
    id.includes("llama-4") ||
    id.includes("qwen3.8") ||
    id.includes("qwen-3.8") ||
    id.includes("muse-spark") ||
    id.includes("vision")
  );
}

function isRetiredVisionPreview(id: string): boolean {
  return id.includes("llama-3.2-11b-vision") || id.includes("llama-3.2-90b-vision");
}

export function isReasoningModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (id.includes("safeguard")) return false;
  return (
    id.includes("gpt-oss") ||
    id.includes("qwen3") ||
    id.includes("qwen-3") ||
    id.includes("r1") ||
    id.includes("reasoning")
  );
}

export function categorizeModel(modelId: string): GroqModel["category"] {
  const id = modelId.toLowerCase();
  if (isAudioSttModel(id) || isAudioTtsModel(id)) return "audio";
  if (isSafetyModel(id)) return "safety";
  if (isVisionModel(id)) return "vision";
  if (isReasoningModel(id)) return "reasoning";
  if (
    id.includes("llama-3.1") ||
    id.includes("llama-3.3") ||
    id.includes("kimi")
  ) {
    return "production";
  }
  return "general";
}

export function getModelCapabilities(
  modelId: string,
  modelMeta?: GroqModel
): ModelCapabilities {
  const id = modelId.toLowerCase();
  const retired = isModelRetired(id);
  const category = categorizeModel(id);
  const supportsChat = isChatModel(id);
  const supportsVision = isVisionModel(id);
  const supportsReasoning = isReasoningModel(id);

  let reasoningEfforts: ReasoningEffort[] = [];
  if (id.includes("gpt-oss")) {
    reasoningEfforts = ["low", "medium", "high"];
  } else if (id.includes("qwen3.8") || id.includes("qwen3.6") || id.includes("qwen-3.8")) {
    reasoningEfforts = ["none", "low", "medium", "high"];
  } else if (id.includes("qwen3")) {
    reasoningEfforts = ["none", "default"];
  } else if (supportsReasoning) {
    reasoningEfforts = ["low", "medium", "high"];
  }

  const supportsBuiltInTools = id.includes("gpt-oss") && !id.includes("safeguard");
  const supportsJsonSchema =
    supportsChat &&
    (id.includes("llama-4") ||
      id.includes("gpt-oss") ||
      id.includes("qwen3") ||
      id.includes("kimi-k2"));

  const contextWindow =
    modelMeta?.context_window ||
    (id.includes("prompt-guard") ? 512 : id.includes("allam") ? 4096 : 131072);
  let maxOutputTokens = modelMeta?.max_output_tokens || 8192;
  if (!modelMeta?.max_output_tokens) {
    if (id.includes("gpt-oss")) maxOutputTokens = 65536;
    else if (id.includes("qwen3-32b")) maxOutputTokens = 40960;
    else if (id.includes("qwen3.8")) maxOutputTokens = 16384;
    else if (id.includes("llama-3.3")) maxOutputTokens = 32768;
    else if (id.includes("kimi-k2")) maxOutputTokens = 16384;
    else if (id.includes("allam")) maxOutputTokens = 4096;
  }

  return {
    isRetired: retired,
    category: category || "general",
    supportsChat,
    supportsVision,
    supportsReasoning,
    reasoningEfforts,
    supportsReasoningFormat: supportsReasoning && !id.includes("gpt-oss"),
    supportsBuiltInTools,
    supportsTools: supportsChat && !id.includes("prompt-guard"),
    supportsJsonMode: supportsChat,
    supportsJsonSchema,
    supportsServiceTier: supportsChat,
    contextWindow,
    maxOutputTokens: Math.min(maxOutputTokens, contextWindow),
  };
}

export function deduplicateModels(models: GroqModel[]): GroqModel[] {
  const seen = new Set<string>();
  const out: GroqModel[] = [];
  for (const m of models) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      out.push(m);
    }
  }
  return out;
}

export function pickPreferredChatModel(models: GroqModel[]): string {
  const preferredOrder = [
    "openai/gpt-oss-20b",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "qwen/qwen3.8-27b",
    "qwen/qwen3-32b",
    "openai/gpt-oss-120b",
  ];
  const chatIds = new Set(
    models.filter((m) => isChatModel(m.id) && !isModelRetired(m.id)).map((m) => m.id)
  );
  for (const id of preferredOrder) {
    if (chatIds.has(id)) return id;
  }
  const firstActive = models.find((m) => isChatModel(m.id) && !isModelRetired(m.id));
  return firstActive ? firstActive.id : "openai/gpt-oss-20b";
}

export function pickPreferredVisionModel(models: GroqModel[]): string {
  const preferredOrder = [
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "qwen/qwen3.8-27b",
  ];
  const visionIds = new Set(models.filter((m) => isVisionModel(m.id)).map((m) => m.id));
  for (const id of preferredOrder) {
    if (visionIds.has(id)) return id;
  }
  const first = models.find((m) => isVisionModel(m.id));
  return first ? first.id : "meta-llama/llama-4-scout-17b-16e-instruct";
}

export const ORPHEUS_VOICES = {
  english: [
    { id: "autumn", label: "autumn (default)" },
    { id: "diana", label: "diana" },
    { id: "hannah", label: "hannah" },
    { id: "austin", label: "austin" },
    { id: "daniel", label: "daniel" },
    { id: "troy", label: "troy" },
  ],
  arabic: [
    { id: "fahad", label: "fahad (default)" },
    { id: "sultan", label: "sultan" },
    { id: "abdullah", label: "abdullah" },
    { id: "lulwa", label: "lulwa" },
    { id: "noura", label: "noura" },
    { id: "aisha", label: "aisha" },
  ],
} as const;
