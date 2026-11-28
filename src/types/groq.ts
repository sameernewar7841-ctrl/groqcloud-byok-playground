export type TabId = 
  | "chat-reasoning" 
  | "vision-audio" 
  | "agents-tools" 
  | "safety-guardrails" 
  | "batch-tiers";

export type ApiMode = "chat" | "responses";

export type ServiceTier = "on_demand" | "flex";

export type ReasoningEffort = "none" | "low" | "medium" | "high";

export type ReasoningFormat = "raw" | "parsed" | "hidden";

export type StructuredOutputMode = "off" | "json_mode" | "json_schema";

export interface JsonSchemaConfig {
  name: string;
  schema: string; // JSON string
  strict: boolean;
}

export interface McpServerConfig {
  id: string;
  label: string;
  url: string;
  authHeader?: string;
  isActive: boolean;
  type: "custom" | "google_workspace";
  service?: "gmail" | "calendar" | "drive";
}

export interface GroqModel {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  active?: boolean;
  context_window?: number;
  max_output_tokens?: number;
  category?: "reasoning" | "production" | "vision" | "audio" | "safety" | "general";
  description?: string;
  speed_estimate?: string;
  supports_reasoning?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  reasoning_content?: string;
  refusal?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
  citations?: { title: string; url: string; snippet?: string }[];
  code_output?: string;
  metrics?: {
    tokensPerSecond?: number;
    timeToFirstTokenMs?: number;
    totalLatencyMs?: number;
    promptTokens?: number;
    completionTokens?: number;
    cachedTokens?: number;
    totalTokens?: number;
    retries?: number;
  };
  timestamp: number;
}

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, {
      type: string;
      description: string;
      enum?: string[];
    }>;
    required?: string[];
  };
}

export interface Hyperparameters {
  apiMode: ApiMode;
  serviceTier: ServiceTier;
  temperature: number;
  maxTokens: number;
  topP: number;
  stream: boolean;
  seed?: number;
  stopSequences: string[];
  assistantPrefillEnabled: boolean;
  assistantPrefill: string;
  reasoningEffort: ReasoningEffort;
  reasoningFormat: ReasoningFormat;
  structuredOutputMode: StructuredOutputMode;
  jsonSchemaConfig: JsonSchemaConfig;
  responseFormat: "text" | "json_object";
  browserSearchEnabled: boolean;
  codeInterpreterEnabled: boolean;
  prescreenWithGuardrail: boolean;
}

export interface SafetyCheckResult {
  isSafe: boolean;
  model: string;
  flaggedType?: "violation" | "prompt_injection" | "jailbreak";
  categoryCode?: string;
  categoryName?: string;
  confidenceScore?: number;
  rationale?: string;
  explanation?: string;
  rawOutput: string;
  latencyMs: number;
  evaluationBreakdown: {
    code: string;
    name: string;
    status: "pass" | "violation";
    description: string;
  }[];
}

export interface AudioTranscriptionResult {
  text: string;
  language?: string;
  duration?: number;
  segments?: {
    id: number;
    start: number;
    end: number;
    text: string;
  }[];
  words?: {
    word: string;
    start: number;
    end: number;
  }[];
  latencyMs: number;
}

export interface BatchItem {
  custom_id: string;
  method: "POST";
  url: "/v1/chat/completions" | "/v1/audio/transcriptions" | "/v1/audio/translations" | string;
  body: {
    model?: string;
    messages?: { role: string; content: string }[];
    max_tokens?: number;
    temperature?: number;
    [key: string]: unknown;
  };
}

export interface GroqBatchJob {
  id: string;
  object?: string;
  endpoint: string;
  input_file_id: string;
  output_file_id?: string | null;
  error_file_id?: string | null;
  status: "validating" | "in_progress" | "finalizing" | "completed" | "failed" | "cancelled" | "expired";
  created_at: number;
  in_progress_at?: number | null;
  completed_at?: number | null;
  failed_at?: number | null;
  request_counts: {
    total: number;
    completed: number;
    failed: number;
  };
  metadata?: Record<string, string>;
}
