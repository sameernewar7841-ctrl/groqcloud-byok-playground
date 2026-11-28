import { RunTelemetry, ToolCall } from "@/types/groq";

export interface ParsedGroqError {
  status: number;
  code:
    | "missing_api_key"
    | "unauthorized"
    | "rate_limited"
    | "flex_capacity"
    | "model_not_found"
    | "bad_request"
    | "aborted"
    | "upstream_error"
    | "network_error";
  message: string;
  retryAfter?: number;
}

export async function parseErrorResponse(res: Response): Promise<ParsedGroqError> {
  let message = `Request failed with HTTP ${res.status}.`;
  let code: ParsedGroqError["code"] =
    res.status === 401 || res.status === 403
      ? "unauthorized"
      : res.status === 429
      ? "rate_limited"
      : res.status === 498
      ? "flex_capacity"
      : res.status >= 400 && res.status < 500
      ? "bad_request"
      : "upstream_error";
  let retryAfter: number | undefined;

  try {
    const data = await res.json();
    if (data?.error) message = String(data.error);
    if (data?.code) code = data.code;
    if (typeof data?.retryAfter === "number") retryAfter = data.retryAfter;
  } catch {
    // Keep status fallback
  }

  return { status: res.status, code, message, retryAfter };
}

export interface StreamCallbacks {
  model: string;
  apiMode: "chat" | "responses";
  startTime: number;
  onUpdate: (partial: {
    content: string;
    reasoning: string;
    toolCalls?: ToolCall[];
    executedTools?: { type: string; arguments?: unknown; output?: unknown }[];
    telemetry: RunTelemetry;
  }) => void;
}

export async function consumeGroqSseStream(
  response: Response,
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<{
  content: string;
  reasoning: string;
  toolCalls: ToolCall[];
  executedTools: { type: string; arguments?: unknown; output?: unknown }[];
  telemetry: RunTelemetry;
  stopped: boolean;
}> {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  let content = "";
  let reasoning = "";
  let finishReason: string | undefined;
  let firstTokenTime: number | null = null;
  type RawUsage = {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    input_tokens?: number;
    output_tokens?: number;
    completion_time?: number;
    prompt_tokens_details?: { cached_tokens?: number };
    input_tokens_details?: { cached_tokens?: number };
  };
  let usage: RawUsage | null = null;

  const toolCallsMap = new Map<number, ToolCall>();
  const executedTools: { type: string; arguments?: unknown; output?: unknown }[] = [];

  const buildTelemetry = (stopped = false): RunTelemetry => {
    const now = performance.now();
    const totalMs = Math.round(now - callbacks.startTime);
    const ttftMs = firstTokenTime !== null ? Math.round(firstTokenTime - callbacks.startTime) : undefined;
    const promptTokens = usage?.prompt_tokens ?? usage?.input_tokens;
    const completionTokens = usage?.completion_tokens ?? usage?.output_tokens;
    const totalTokens = usage?.total_tokens ??
      (promptTokens !== undefined && completionTokens !== undefined
        ? promptTokens + completionTokens
        : undefined);
    const cachedTokens =
      usage?.prompt_tokens_details?.cached_tokens ??
      usage?.input_tokens_details?.cached_tokens;

    let tokensPerSecond: number | undefined;
    if (completionTokens && usage?.completion_time && usage.completion_time > 0) {
      tokensPerSecond = Math.round(completionTokens / usage.completion_time);
    } else if (completionTokens && totalMs > 0) {
      const generationSeconds = Math.max(
        0.05,
        (totalMs - (ttftMs || 0)) / 1000
      );
      tokensPerSecond = Math.round(completionTokens / generationSeconds);
    }

    return {
      model: callbacks.model,
      ttftMs,
      totalMs,
      promptTokens,
      completionTokens,
      totalTokens,
      cachedTokens,
      tokensPerSecond,
      stopped,
      finishReason,
    };
  };

  if (!reader) {
    return {
      content: "",
      reasoning: "",
      toolCalls: [],
      executedTools: [],
      telemetry: buildTelemetry(false),
      stopped: false,
    };
  }

  let stopped = false;

  try {
    while (true) {
      if (signal.aborted) {
        stopped = true;
        break;
      }

      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }

        if (callbacks.apiMode === "responses") {
          const eventType = String(parsed.type || "");
          if (eventType === "response.output_text.delta" && typeof parsed.delta === "string") {
            if (firstTokenTime === null) firstTokenTime = performance.now();
            content += parsed.delta;
          } else if (
            (eventType === "response.reasoning_text.delta" ||
              eventType === "response.reasoning_summary_text.delta" ||
              eventType === "response.reasoning.delta") &&
            typeof parsed.delta === "string"
          ) {
            if (firstTokenTime === null) firstTokenTime = performance.now();
            reasoning += parsed.delta;
          } else if (eventType === "response.completed") {
            const respObj = parsed.response as Record<string, unknown> | undefined;
            if (respObj?.usage) {
              usage = respObj.usage as RawUsage;
            }
          }
        } else {
          // Chat Completions SSE
          const choices = parsed.choices as Array<Record<string, unknown>> | undefined;
          const delta = choices?.[0]?.delta as Record<string, unknown> | undefined;
          const reasonFinish = choices?.[0]?.finish_reason;
          if (typeof reasonFinish === "string" && reasonFinish) {
            finishReason = reasonFinish;
          }

          if (typeof delta?.content === "string" && delta.content.length > 0) {
            if (firstTokenTime === null) firstTokenTime = performance.now();
            content += delta.content;
          }

          if (typeof delta?.reasoning === "string" && delta.reasoning.length > 0) {
            if (firstTokenTime === null) firstTokenTime = performance.now();
            reasoning += delta.reasoning;
          }

          if (Array.isArray(delta?.executed_tools)) {
            for (const tool of delta.executed_tools as Array<Record<string, unknown>>) {
              executedTools.push({
                type: String(tool.type || "tool"),
                arguments: tool.arguments,
                output: tool.output,
              });
            }
          }

          if (Array.isArray(delta?.tool_calls)) {
            for (const tc of delta.tool_calls as Array<Record<string, unknown>>) {
              const idx = typeof tc.index === "number" ? tc.index : 0;
              const existing = toolCallsMap.get(idx) || {
                id: String(tc.id || `call_${idx}`),
                type: "function" as const,
                function: { name: "", arguments: "" },
              };
              if (typeof tc.id === "string" && tc.id) existing.id = tc.id;
              const fn = tc.function as Record<string, unknown> | undefined;
              if (typeof fn?.name === "string") existing.function.name += fn.name;
              if (typeof fn?.arguments === "string") existing.function.arguments += fn.arguments;
              toolCallsMap.set(idx, existing);
            }
          }

          const xGroq = parsed.x_groq as Record<string, unknown> | undefined;
          if (parsed.usage) {
            usage = parsed.usage as RawUsage;
          } else if (xGroq?.usage) {
            usage = xGroq.usage as RawUsage;
          }
        }

        callbacks.onUpdate({
          content,
          reasoning,
          toolCalls: toolCallsMap.size > 0 ? Array.from(toolCallsMap.values()) : undefined,
          executedTools: executedTools.length > 0 ? executedTools : undefined,
          telemetry: buildTelemetry(false),
        });
      }
    }
  } catch (err) {
    if (signal.aborted || (err instanceof Error && err.name === "AbortError")) {
      stopped = true;
    } else {
      throw err;
    }
  } finally {
    if (signal.aborted) {
      stopped = true;
      reader.cancel().catch(() => {});
    }
  }

  const telemetry = buildTelemetry(stopped);
  return {
    content,
    reasoning,
    toolCalls: Array.from(toolCallsMap.values()),
    executedTools,
    telemetry,
    stopped,
  };
}
