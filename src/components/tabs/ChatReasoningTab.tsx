"use client";

import React, { useState, useRef, useEffect } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { ChatMessage } from "@/types/groq";
import { isReasoningModel, isChatModel } from "@/lib/default-models";
import { ShinyText } from "@/components/reactbits/ShinyText";
import { Magnet } from "@/components/reactbits/Magnet";
import { BlurText } from "@/components/reactbits/BlurText";
import { SpotlightCard } from "@/components/reactbits/SpotlightCard";
import {
  Send,
  Square,
  Sparkles,
  Zap,
  Clock,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  Trash2,
  Brain,
  Code2,
  Terminal,
  Key,
  Flame,
  AlertTriangle,
  FileCode,
  Globe,
} from "lucide-react";

export function ChatReasoningTab({
  externalPrompt,
  onClearExternalPrompt,
}: {
  externalPrompt?: string;
  onClearExternalPrompt?: () => void;
}) {
  const { apiKey, activeModel, setActiveModel, setIsKeyModalOpen, models } = useApiKey();
  const {
    systemPrompt,
    setSystemPrompt,
    hyperparameters,
    setLatestTelemetry,
    setIsCodeModalOpen,
    setActiveTab,
  } = useWorkspace();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "init-assistant",
      role: "assistant",
      content: "Hello! I am ready to process your prompts on Groq LPUs. Select an inference model or enter your prompt below to start.",
      timestamp: 0,
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSystemOpen, setIsSystemOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedModel, setCopiedModel] = useState(false);
  const [openReasoningMap, setOpenReasoningMap] = useState<Record<string, boolean>>({});

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll on messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Load external prompt if selected from presets
  useEffect(() => {
    if (externalPrompt) {
      setInput(externalPrompt);
      if (onClearExternalPrompt) onClearExternalPrompt();
      textareaRef.current?.focus();
    }
  }, [externalPrompt, onClearExternalPrompt]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleReasoning = (msgId: string) => {
    setOpenReasoningMap((prev) => ({
      ...prev,
      [msgId]: !prev[msgId],
    }));
  };

  const handleClearChat = () => {
    if (isLoading && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setMessages([]);
    setInput("");
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const parseReasoningAndContent = (fullText: string, format: string) => {
    if (format === "raw") {
      return { reasoning: undefined, content: fullText };
    }

    // Check for DeepSeek R1 / QwQ <think>...</think> pattern
    const thinkRegex = /<think>([\s\S]*?)<\/think>/i;
    const match = fullText.match(thinkRegex);
    if (match) {
      const reasoning = match[1].trim();
      const cleanContent = fullText.replace(thinkRegex, "").trim();
      if (format === "hidden") {
        return { reasoning: undefined, content: cleanContent };
      }
      return { reasoning, content: cleanContent };
    }

    // Check for open <think> during live streaming
    const openThinkRegex = /<think>([\s\S]*)$/i;
    const openMatch = fullText.match(openThinkRegex);
    if (openMatch) {
      if (format === "hidden") {
        return { reasoning: undefined, content: "" };
      }
      return { reasoning: openMatch[1].trim(), content: "" };
    }

    return { reasoning: undefined, content: fullText };
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isLoading) return;

    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    // Guard against decommissioned, audio, or inaccessible models
    const isDecommissionedOrInvalid =
      !isChatModel(activeModel) ||
      activeModel.includes("deepseek-r1-distill-llama-70b") ||
      activeModel.includes("qwen-qwq-32b") ||
      activeModel.includes("gemma2-9b-it") ||
      activeModel.includes("vision-preview") ||
      activeModel.includes("llama-3.3-70b-versatile");

    if (isDecommissionedOrInvalid) {
      setActiveModel("openai/gpt-oss-20b");
    }

    const effectiveModel = isDecommissionedOrInvalid ? "openai/gpt-oss-20b" : activeModel;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");

    // Optional Global Guardrail Pre-Screening check
    if (hyperparameters.prescreenWithGuardrail) {
      try {
        const modRes = await fetch("/api/groq/moderate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-groq-api-key": apiKey,
          },
          body: JSON.stringify({ prompt: input.trim() }),
        });
        const modData = await modRes.json();
        if (modRes.ok && !modData.isSafe) {
          setMessages([
            ...newMessages,
            {
              id: `guardrail-blocked-${Date.now()}`,
              role: "assistant",
              content: `[Prompt Blocked by Guardrail Pre-Screening]: ${modData.rationale || "Policy violation detected"}. Category: ${modData.categoryCode || "Unsafe"}. You can disable pre-screening in Tab 4 (Safety & Guardrails) if desired.`,
              timestamp: Date.now(),
            },
          ]);
          return;
        }
      } catch {
        // Continue if moderate call fails
      }
    }

    const assistantMsgId = `assistant-${Date.now()}`;
    const initialAssistantMessage: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: Date.now(),
    };

    setMessages([...newMessages, initialAssistantMessage]);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const startTime = Date.now();
    let firstTokenTime: number | null = null;
    let accumulatedText = "";
    let accumulatedReasoning = "";
    let refusalReason: string | null = null;
    let promptTokens = Math.ceil(
      (systemPrompt.length + newMessages.reduce((acc, m) => acc + m.content.length, 0)) / 4
    );
    let completionTokens = 0;
    let cachedTokens = 0;

    try {
      // System prompt is placed first to maximize automatic Prompt Caching prefix hits!
      const apiMessages: { role: string; content: string }[] = [];
      if (systemPrompt && systemPrompt.trim()) {
        apiMessages.push({ role: "system", content: systemPrompt.trim() });
      }

      newMessages.forEach((m) => {
        if (m.content) {
          apiMessages.push({ role: m.role, content: m.content });
        }
      });

      // Assistant prefilling if enabled
      if (hyperparameters.assistantPrefillEnabled && hyperparameters.assistantPrefill.trim()) {
        apiMessages.push({
          role: "assistant",
          content: hyperparameters.assistantPrefill.trim(),
        });
      }

      // Format response_format
      let responseFormatPayload: Record<string, unknown> | undefined = undefined;
      if (hyperparameters.structuredOutputMode === "json_mode") {
        responseFormatPayload = { type: "json_object" };
      } else if (hyperparameters.structuredOutputMode === "json_schema") {
        try {
          const parsedSchema = JSON.parse(hyperparameters.jsonSchemaConfig.schema);
          responseFormatPayload = {
            type: "json_schema",
            json_schema: {
              name: hyperparameters.jsonSchemaConfig.name || "custom_schema",
              schema: parsedSchema,
              strict: hyperparameters.jsonSchemaConfig.strict,
            },
          };
        } catch {
          // If schema has syntax error, fallback to json_object
          responseFormatPayload = { type: "json_object" };
        }
      }

      const endpoint = hyperparameters.apiMode === "responses" ? "/api/groq/responses" : "/api/groq/chat";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: effectiveModel,
          messages: apiMessages,
          input: hyperparameters.apiMode === "responses" ? apiMessages : undefined,
          temperature: hyperparameters.temperature,
          max_tokens: hyperparameters.maxTokens,
          top_p: hyperparameters.topP,
          stream: hyperparameters.stream,
          stop: hyperparameters.stopSequences.length > 0 ? hyperparameters.stopSequences : undefined,
          reasoning_effort: isReasoningModel(effectiveModel) ? hyperparameters.reasoningEffort : undefined,
          reasoning_format: isReasoningModel(effectiveModel) ? hyperparameters.reasoningFormat : undefined,
          response_format: responseFormatPayload,
          browser_search: hyperparameters.browserSearchEnabled,
          code_interpreter: hyperparameters.codeInterpreterEnabled,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP error ${res.status}`);
      }

      // Non-streaming response branch
      if (!hyperparameters.stream) {
        const json = await res.json();
        const choice = json.choices?.[0];
        const rawContent = choice?.message?.content || "";
        const rawReasoning = choice?.message?.reasoning_content || "";
        refusalReason = choice?.message?.refusal || null;

        const telemetry = json.telemetry || {};
        const totalLatencyMs = Date.now() - startTime;
        completionTokens = telemetry.completionTokens || Math.ceil(rawContent.length / 4);
        promptTokens = telemetry.promptTokens || promptTokens;
        cachedTokens = telemetry.cachedTokens || 0;
        const tokensPerSecond =
          telemetry.tokensPerSecond ||
          (totalLatencyMs > 0 ? Math.round(completionTokens / (totalLatencyMs / 1000)) : 0);

        let finalReasoning = rawReasoning;
        let finalContent = rawContent;

        if (!finalReasoning && rawContent.includes("<think>")) {
          const parsed = parseReasoningAndContent(rawContent, hyperparameters.reasoningFormat);
          finalReasoning = parsed.reasoning || "";
          finalContent = parsed.content;
        }

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                ...msg,
                content: finalContent,
                reasoning_content: finalReasoning || undefined,
                refusal: refusalReason,
                metrics: {
                  tokensPerSecond,
                  timeToFirstTokenMs: totalLatencyMs,
                  totalLatencyMs,
                  promptTokens,
                  completionTokens,
                  cachedTokens,
                  totalTokens: promptTokens + completionTokens,
                },
              }
              : msg
          )
        );

        setLatestTelemetry({
          tokensPerSecond,
          timeToFirstTokenMs: totalLatencyMs,
          totalLatencyMs,
          promptTokens,
          completionTokens,
          cachedTokens,
          totalTokens: promptTokens + completionTokens,
        });

        setIsLoading(false);
        return;
      }

      // SSE Streaming response
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No readable stream response");

      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data:")) continue;

          const dataStr = trimmed.replace(/^data:\s*/, "");
          if (dataStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(dataStr);

            // Record custom telemetry event sent from route handler
            if (parsed.telemetry) {
              const tel = parsed.telemetry;
              if (tel.timeToFirstTokenMs !== undefined) firstTokenTime = tel.timeToFirstTokenMs;
              if (tel.promptTokens !== undefined) promptTokens = tel.promptTokens;
              if (tel.completionTokens !== undefined) completionTokens = tel.completionTokens;
              if (tel.cachedTokens !== undefined) cachedTokens = tel.cachedTokens;
              continue;
            }

            // Record TTFT on first token
            if (firstTokenTime === null) {
              firstTokenTime = Date.now() - startTime;
            }

            const delta = parsed.choices?.[0]?.delta || parsed.delta;
            if (delta) {
              if (delta.content) {
                accumulatedText += delta.content;
                completionTokens++;
              }
              if (delta.reasoning_content) {
                accumulatedReasoning += delta.reasoning_content;
              }
              if (delta.refusal) {
                refusalReason = (refusalReason || "") + delta.refusal;
              }
            }

            if (parsed.usage) {
              if (parsed.usage.prompt_tokens) promptTokens = parsed.usage.prompt_tokens;
              if (parsed.usage.completion_tokens) completionTokens = parsed.usage.completion_tokens;
              if (parsed.usage.prompt_tokens_details?.cached_tokens !== undefined) {
                cachedTokens = parsed.usage.prompt_tokens_details.cached_tokens;
              }
            }

            let effectiveReasoning = accumulatedReasoning;
            let effectiveContent = accumulatedText;

            if (!effectiveReasoning && accumulatedText.includes("<think>")) {
              const parsedText = parseReasoningAndContent(accumulatedText, hyperparameters.reasoningFormat);
              effectiveReasoning = parsedText.reasoning || "";
              effectiveContent = parsedText.content;
            }

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? {
                    ...msg,
                    content: effectiveContent,
                    reasoning_content: effectiveReasoning || undefined,
                    refusal: refusalReason,
                  }
                  : msg
              )
            );
          } catch {
            // Ignore malformed chunk
          }
        }
      }

      const totalLatencyMs = Date.now() - startTime;
      const ttft = firstTokenTime ?? totalLatencyMs;
      const tokensPerSecond =
        totalLatencyMs > 0 && completionTokens > 0
          ? Math.round(completionTokens / (totalLatencyMs / 1000))
          : 0;

      let finalReasoning = accumulatedReasoning;
      let finalContent = accumulatedText;

      if (!finalReasoning && accumulatedText.includes("<think>")) {
        const parsed = parseReasoningAndContent(accumulatedText, hyperparameters.reasoningFormat);
        finalReasoning = parsed.reasoning || "";
        finalContent = parsed.content;
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? {
              ...msg,
              content: finalContent || accumulatedText,
              reasoning_content: finalReasoning || undefined,
              refusal: refusalReason,
              metrics: {
                tokensPerSecond,
                timeToFirstTokenMs: ttft,
                totalLatencyMs,
                promptTokens,
                completionTokens,
                cachedTokens,
                totalTokens: promptTokens + completionTokens,
              },
            }
            : msg
        )
      );

      setLatestTelemetry({
        tokensPerSecond,
        timeToFirstTokenMs: ttft,
        totalLatencyMs,
        promptTokens,
        completionTokens,
        cachedTokens,
        totalTokens: promptTokens + completionTokens,
      });
    } catch (err: unknown) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
      const errMsg = err instanceof Error ? err.message : "Error during inference";
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? {
              ...msg,
              content: `Error: ${errMsg}`,
            }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-hidden">
      {/* Sleek Minimal Playground Toolbar (Matching Groq Console) */}
      <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#0B0C0E]/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Playground
          </span>
          <div className="flex items-center gap-1 bg-zinc-200/60 dark:bg-zinc-800/60 p-0.5 rounded-lg border border-zinc-300/40 dark:border-zinc-700/40">
            <span className="px-2.5 py-1 text-xs font-medium rounded-md bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs">
              Chat
            </span>
            <button
              onClick={() => setActiveTab("vision-audio")}
              className="px-2.5 py-1 text-xs font-medium rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              Studio
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Browser Search Active Badge */}
          {hyperparameters.browserSearchEnabled && (
            <span className="px-2 py-1 rounded text-[11px] font-mono bg-[#F55036]/10 text-[#F55036] border border-[#F55036]/20 flex items-center gap-1">
              <Globe className="w-3 h-3" />
              <span>Browser Search Active</span>
            </span>
          )}

          {/* Model Selector Dropdown Pill */}
          <div className="flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
            <select
              value={activeModel}
              onChange={(e) => setActiveModel(e.target.value)}
              className="appearance-none bg-transparent py-1.5 pl-3 pr-7 text-xs font-mono font-medium text-zinc-900 dark:text-zinc-100 focus:outline-hidden cursor-pointer"
            >
              <optgroup label="Frontier Reasoning & Tools">
                {models
                  .filter((m) => isChatModel(m.id) && isReasoningModel(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Production LLMs">
                {models
                  .filter((m) => isChatModel(m.id) && !isReasoningModel(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
              </optgroup>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 -ml-5 pointer-events-none mr-2" />

            <button
              onClick={() => {
                navigator.clipboard.writeText(activeModel);
                setCopiedModel(true);
                setTimeout(() => setCopiedModel(false), 1500);
              }}
              title="Copy Model ID"
              className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 border-l border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              {copiedModel ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* View Code Button */}
          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-mono text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5 text-[#F55036] shrink-0" />
            <span className="whitespace-nowrap">View code</span>
          </button>
        </div>
      </div>

      {/* System Prompt Bar */}
      <div className="border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/30 dark:bg-zinc-900/20 px-4 py-2 flex items-center justify-between text-xs">
        <button
          onClick={() => setIsSystemOpen(!isSystemOpen)}
          className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium"
        >
          {isSystemOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold uppercase">
            SYSTEM
          </span>
          <span className="text-zinc-500 dark:text-zinc-400 truncate max-w-lg">
            {systemPrompt || "Enter system message (Optional)"}
          </span>
        </button>
        <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
          <ShinyText text="Cached Prefix (50% Off)" speed={3} />
        </span>
      </div>
      {isSystemOpen && (
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            placeholder="Enter system instructions..."
            rows={2}
            className="w-full p-2.5 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden focus:border-[#F55036]"
          />
        </div>
      )}

      {(!isChatModel(activeModel) ||
        activeModel.includes("deepseek-r1-distill-llama-70b") ||
        activeModel.includes("qwen-qwq-32b") ||
        activeModel.includes("gemma2-9b-it") ||
        activeModel.includes("vision-preview") ||
        activeModel.includes("llama-3.3-70b-versatile")) && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between shrink-0">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                The model &quot;{activeModel}&quot; is decommissioned or not accessible.
              </span>
            </span>
            <button
              onClick={() => setActiveModel("openai/gpt-oss-20b")}
              className="px-2.5 py-1 rounded bg-[#F55036] text-white font-medium text-[11px] hover:bg-[#d63f28] transition-colors"
            >
              Switch to OpenAI GPT-OSS 20B
            </button>
          </div>
        )}

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        {!apiKey && (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 dark:bg-amber-500/10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  BYOK API Key Required for Live LPU Inference
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Connect your Groq API key to test ultra-low latency streaming with zero server-side storage.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsKeyModalOpen(true)}
              className="px-3 py-1.5 text-xs font-medium bg-[#F55036] hover:bg-[#E04027] text-white rounded-lg shadow-xs transition-colors shrink-0"
            >
              Enter API Key
            </button>
          </div>
        )}

        {messages.map((message) => {
          const isUser = message.role === "user";

          return (
            <div
              key={message.id}
              className={`flex flex-col space-y-1.5 ${isUser ? "items-end" : "items-start"
                }`}
            >
              {/* Message Header */}
              <div className="flex items-center gap-2 px-1 text-[11px] font-mono text-zinc-400">
                <span className="font-semibold uppercase tracking-wider text-zinc-500">
                  {isUser ? "User" : `Groq LPU (${hyperparameters.apiMode === "responses" ? "Responses API" : "Chat"})`}
                </span>
                <span>•</span>
                <span>{message.timestamp > 0 ? new Date(message.timestamp).toLocaleTimeString() : "Ready"}</span>
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-3xl rounded-xl p-4 text-xs leading-relaxed select-text ${isUser
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700/80"
                  : "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-xs w-full"
                  }`}
              >
                {/* Model Refusal Badge */}
                {message.refusal && (
                  <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 space-y-1 text-red-700 dark:text-red-300 font-mono text-xs">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                      <span>Model Programmatic Refusal</span>
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-90">{message.refusal}</p>
                  </div>
                )}

                {/* Collapsible Reasoning Trace Block */}
                {message.reasoning_content && (
                  <div className="mb-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
                    <button
                      onClick={() => toggleReasoning(message.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 text-xs font-medium transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <Brain className="w-3.5 h-3.5 text-[#F55036]" />
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                          Reasoning Trace
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          ({message.reasoning_content.length} chars • effort: {hyperparameters.reasoningEffort})
                        </span>
                      </div>
                      {openReasoningMap[message.id] ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {openReasoningMap[message.id] && (
                      <div className="px-3 pb-3 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800/60 pt-2 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                        {message.reasoning_content}
                      </div>
                    )}
                  </div>
                )}

                {/* Message Body */}
                <div className="whitespace-pre-wrap font-sans text-xs sm:text-[13px] leading-relaxed">
                  {message.content ? (
                    message.content
                  ) : isLoading && !isUser ? (
                    <div className="flex items-center gap-2 text-zinc-400 font-mono text-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F55036] animate-ping" />
                      <span>Streaming response from Groq LPU cluster...</span>
                    </div>
                  ) : null}
                </div>

                {/* Telemetry Metrics Bar for Assistant */}
                {!isUser && message.metrics && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                    <div className="flex flex-wrap items-center gap-3">
                      {message.metrics.tokensPerSecond ? (
                        <span className="flex items-center gap-1 text-[#F55036] font-semibold">
                          <Zap className="w-3 h-3" />
                          <span>{message.metrics.tokensPerSecond} tok/s</span>
                        </span>
                      ) : null}

                      {message.metrics.timeToFirstTokenMs ? (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-zinc-400" />
                          <span>TTFT: {message.metrics.timeToFirstTokenMs}ms</span>
                        </span>
                      ) : null}

                      {message.metrics.totalLatencyMs ? (
                        <span>Latency: {message.metrics.totalLatencyMs}ms</span>
                      ) : null}

                      {message.metrics.cachedTokens !== undefined && message.metrics.cachedTokens > 0 ? (
                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                          <Flame className="w-3 h-3" />
                          <span>{message.metrics.cachedTokens} cached tokens</span>
                        </span>
                      ) : null}

                      {message.metrics.completionTokens ? (
                        <span>Tokens: {message.metrics.promptTokens} in / {message.metrics.completionTokens} out</span>
                      ) : null}
                    </div>

                    <button
                      onClick={() => handleCopy(message.id, message.content)}
                      className="p-1 hover:text-zinc-900 dark:hover:text-zinc-100 rounded transition-colors"
                      title="Copy response"
                    >
                      {copiedId === message.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 md:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto space-y-2">
          {/* Assistant Prefill indicator banner if active */}
          {hyperparameters.assistantPrefillEnabled && hyperparameters.assistantPrefill && (
            <div className="px-2.5 py-1 rounded bg-[#F55036]/10 border border-[#F55036]/20 text-[11px] font-mono text-[#F55036] flex items-center justify-between">
              <span>Assistant response will be prefilled with: <code>&quot;{hyperparameters.assistantPrefill}&quot;</code></span>
              <span className="text-[10px] text-zinc-400">Prefilling active</span>
            </div>
          )}

          <div className="relative rounded-xl border border-zinc-300 dark:border-zinc-700/80 bg-zinc-50/50 dark:bg-[#121316] focus-within:border-[#F55036] focus-within:ring-1 focus-within:ring-[#F55036] transition-all">
            <div className="pt-2 px-3 flex items-center justify-between text-[10px] font-mono text-zinc-400">
              <span className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold uppercase">
                USER
              </span>
              {hyperparameters.browserSearchEnabled && (
                <span className="text-[#F55036] flex items-center gap-1 font-sans">
                  <Globe className="w-3 h-3" />
                  <span>Browser Search Active</span>
                </span>
              )}
            </div>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter user message..."
              rows={3}
              className="w-full p-3 text-xs sm:text-[13px] bg-transparent resize-none text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInput("")}
                title="Add message"
                className="px-2.5 py-1 text-xs font-mono rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
              >
                +
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                className="px-2.5 py-1 text-xs rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isLoading ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="px-4 py-1.5 text-xs font-mono font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg flex items-center gap-1 shadow-xs transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <Magnet padding={20} magnetStrength={0.2}>
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="px-5 py-1.5 bg-[#F55036] hover:bg-[#d63f28] text-white disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-medium font-sans shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Submit</span>
                    <span className="text-[10px] font-mono opacity-80">⌘ ↵</span>
                  </button>
                </Magnet>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
