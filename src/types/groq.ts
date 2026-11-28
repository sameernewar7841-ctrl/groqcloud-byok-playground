export type WorkspaceId =
  | "chat"
  | "vision"
  | "transcription"
  | "speech"
  | "agents"
  | "safety"
  | "batch";

export type PlaygroundMode = "chat" | "studio";

export type StorageType = "memory" | "localStorage";

export type ServiceTier = "on_demand" | "flex" | "auto";

export type ReasoningEffort = "none" | "default" | "low" | "medium" | "high";

export type ReasoningFormat = "parsed" | "raw" | "hidden";

export type StructuredOutputMode = "off" | "json_mode" | "json_schema";

export type ModelCategory =
  | "reasoning"
  | "vision"
  | "production"
  | "audio"
  | "safety"
  | "general";

export interface GroqModel {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  active?: boolean;
  context_window?: number;
  max_output_tokens?: number;
  max_completion_tokens?: number;
  category?: ModelCategory;
  supports_reasoning?: boolean;
  description?: string;
}

export interface ModelCapabilities {
  isRetired: boolean;
  category: ModelCategory;
  supportsChat: boolean;
  supportsVision: boolean;
  supportsReasoning: boolean;
  reasoningEfforts: ReasoningEffort[];
  supportsReasoningFormat: boolean;
  supportsBuiltInTools: boolean;
  supportsTools: boolean;
  supportsJsonMode: boolean;
  supportsJsonSchema: boolean;
  supportsServiceTier: boolean;
  contextWindow: number;
  maxOutputTokens: number;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  enabledInChat?: boolean;
}

export interface McpServerConfig {
  id: string;
  serverLabel: string;
  serverUrl: string;
  requireApproval: "never" | "always";
  enabled: boolean;
  connectorId?: string;
  authorization?: string;
}

export interface JsonSchemaConfig {
  name: string;
  strict: boolean;
  schema: string;
}

export interface Hyperparameters {
  temperature: number;
  maxTokens: number;
  topP: number;
  stream: boolean;
  stopSequences: string[];
  seed?: number;
  serviceTier: ServiceTier;
  reasoningEffort: ReasoningEffort;
  reasoningFormat: ReasoningFormat;
  structuredOutputMode: StructuredOutputMode;
  jsonSchemaConfig: JsonSchemaConfig;
  assistantPrefillEnabled: boolean;
  assistantPrefill: string;
  apiMode: "chat" | "responses";
  browserSearchEnabled: boolean;
  codeInterpreterEnabled: boolean;
  parallelToolCalls: boolean;
  safetyScreenEnabled: boolean;
}

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface RunTelemetry {
  model: string;
  ttftMs?: number;
  totalMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  tokensPerSecond?: number;
  cachedTokens?: number;
  serviceTier?: string;
  stopped?: boolean;
  finishReason?: string;
}

export interface ChatMessage {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  reasoning?: string;
  images?: string[];
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
  executedTools?: { type: string; arguments?: unknown; output?: unknown }[];
  telemetry?: RunTelemetry;
  isError?: boolean;
  errorCode?: string;
  stopped?: boolean;
  createdAt: number;
}

export interface NormalizedRequestSpec {
  title: string;
  endpointPath: string;
  upstreamUrl: string;
  method: "POST" | "GET";
  model?: string;
  bodyType: "json" | "multipart" | "none";
  payload?: Record<string, unknown>;
  formFields?: Record<string, string>;
  pythonMethod?: "chat" | "responses" | "transcription" | "translation" | "speech";
}

export interface PresetExample {
  id: string;
  workspace: WorkspaceId;
  title: string;
  summary: string;
  model: string;
  systemPrompt?: string;
  prompt: string;
  recommendedSettings?: Partial<Hyperparameters>;
}

export interface BatchItem {
  custom_id: string;
  method: string;
  url: string;
  body: Record<string, unknown>;
}

export interface SafetyCheckResult {
  safe: boolean;
  categories?: string[];
  score?: number;
  raw?: string;
}
