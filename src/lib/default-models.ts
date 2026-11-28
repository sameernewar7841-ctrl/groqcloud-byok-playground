import { GroqModel } from "@/types/groq";

export const DEFAULT_GROQ_MODELS: GroqModel[] = [
  {
    id: "openai/gpt-oss-120b",
    category: "reasoning",
    context_window: 131072,
    max_output_tokens: 32768,
    speed_estimate: "~220 tok/s",
    supports_reasoning: true,
    description: "OpenAI GPT-OSS 120B: Frontier open-weights reasoning model with native Browser Search and Code Interpreter on Groq LPUs.",
  },
  {
    id: "openai/gpt-oss-20b",
    category: "reasoning",
    context_window: 65536,
    max_output_tokens: 16384,
    speed_estimate: "~650 tok/s",
    supports_reasoning: true,
    description: "OpenAI GPT-OSS 20B: Compact ultra-fast reasoning model with native Browser Search and Code Interpreter.",
  },
  {
    id: "qwen/qwen3.8-27b",
    category: "reasoning",
    context_window: 32768,
    max_output_tokens: 16384,
    speed_estimate: "~480 tok/s",
    supports_reasoning: true,
    description: "Qwen 3.8 27B: High-efficiency reasoning model with configurable reasoning_effort and parsed thinking traces.",
  },
  {
    id: "qwen/qwen-2.5-coder-32b",
    category: "reasoning",
    context_window: 32768,
    max_output_tokens: 16384,
    speed_estimate: "~450 tok/s",
    supports_reasoning: true,
    description: "Qwen 2.5 Coder 32B: Specialized code generation, refactoring, and technical reasoning model.",
  },
  {
    id: "qwen/qwen-2.5-72b-instruct",
    category: "production",
    context_window: 131072,
    max_output_tokens: 8192,
    speed_estimate: "~320 tok/s",
    supports_reasoning: false,
    description: "Qwen 2.5 72B Instruct: High-intelligence general instruction model with 128k context.",
  },
  {
    id: "llama-3.1-8b-instant",
    category: "production",
    context_window: 131072,
    max_output_tokens: 8192,
    speed_estimate: "~1,250 tok/s",
    supports_reasoning: false,
    description: "Meta Llama 3.1 8B: Ultra high-speed, instant responses with sub-100ms TTFT on Groq LPUs.",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    category: "production",
    context_window: 131072,
    max_output_tokens: 8192,
    speed_estimate: "~300 tok/s",
    supports_reasoning: false,
    description: "Meta Llama 3.3 70B Instruct: Flagship open-weights model with 128k context window.",
  },
  {
    id: "whisper-large-v3-turbo",
    category: "audio",
    context_window: 1500,
    max_output_tokens: 1500,
    speed_estimate: "~216x realtime",
    supports_reasoning: false,
    description: "OpenAI Whisper Large v3 Turbo: Blazing fast multilingual speech-to-text on LPUs.",
  },
  {
    id: "whisper-large-v3",
    category: "audio",
    context_window: 1500,
    max_output_tokens: 1500,
    speed_estimate: "~180x realtime",
    supports_reasoning: false,
    description: "OpenAI Whisper Large v3: State-of-the-art accuracy speech transcription and translation.",
  },
  {
    id: "canopylabs/orpheus-v1-english",
    category: "audio",
    context_window: 2048,
    max_output_tokens: 2048,
    speed_estimate: "Realtime",
    supports_reasoning: false,
    description: "CanopyLabs Orpheus English: Expressive neural voice synthesis on Groq.",
  },
  {
    id: "canopylabs/orpheus-arabic-saudi",
    category: "audio",
    context_window: 2048,
    max_output_tokens: 2048,
    speed_estimate: "Realtime",
    supports_reasoning: false,
    description: "CanopyLabs Orpheus Arabic: Expressive Saudi dialect voice synthesis on Groq.",
  },
  {
    id: "meta-llama/llama-prompt-guard-2-86m",
    category: "safety",
    context_window: 512,
    max_output_tokens: 512,
    speed_estimate: "~1,500 tok/s",
    supports_reasoning: false,
    description: "Meta Llama Prompt Guard 2 86M: Fast security classifier for prompt injection and jailbreak detection.",
  },
  {
    id: "llama-guard-3-8b",
    category: "safety",
    context_window: 8192,
    max_output_tokens: 1024,
    speed_estimate: "~1,100 tok/s",
    supports_reasoning: false,
    description: "Meta Llama Guard 3 8B: MLCommons AI Safety taxonomy content moderation and risk assessment.",
  },
];

export function isReasoningModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return (
    id.includes("gpt-oss") ||
    id.includes("qwen3.8") ||
    id.includes("qwen-3.8") ||
    id.includes("coder") ||
    id.includes("r1") ||
    id.includes("reasoning")
  );
}

export function isChatModel(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (id.includes("whisper")) return false;
  if (id.includes("orpheus")) return false;
  if (id.includes("prompt-guard")) return false;
  if (id.includes("llama-guard")) return false;
  if (id.includes("safeguard")) return false;
  return true;
}

export function categorizeModel(modelId: string): GroqModel["category"] {
  const id = modelId.toLowerCase();
  if (id.includes("whisper") || id.includes("orpheus")) return "audio";
  if (id.includes("vision")) return "vision";
  if (id.includes("guard") || id.includes("safeguard")) return "safety";
  if (isReasoningModel(id)) return "reasoning";
  if (id.includes("llama-3.1") || id.includes("llama-3.3") || id.includes("qwen-2.5")) return "production";
  return "general";
}
