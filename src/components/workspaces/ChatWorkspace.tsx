"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Code2,
  ImagePlus,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  ParsedGroqError,
  consumeGroqSseStream,
  parseErrorResponse,
} from "@/lib/groq-client";
import { buildNormalizedChatSpec } from "@/lib/groq-request";
import {
  getModelCapabilities,
  isChatModel,
  isModelRetired,
  pickPreferredChatModel,
} from "@/lib/models";
import { PLAYGROUND_PRESETS } from "@/lib/presets";
import { ChatMessage, RunTelemetry } from "@/types/groq";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function TelemetryLine({ telemetry }: { telemetry?: RunTelemetry }) {
  if (!telemetry) return null;
  const parts: string[] = [telemetry.model];
  if (telemetry.completionTokens !== undefined) {
    parts.push(`${telemetry.completionTokens} tok`);
  }
  if (telemetry.ttftMs !== undefined) {
    parts.push(`${telemetry.ttftMs} ms TTFT`);
  }
  if (telemetry.tokensPerSecond !== undefined) {
    parts.push(`${telemetry.tokensPerSecond} tok/s`);
  } else if (telemetry.totalMs !== undefined) {
    parts.push(`${telemetry.totalMs} ms`);
  }
  if (telemetry.cachedTokens && telemetry.cachedTokens > 0) {
    parts.push(`${telemetry.cachedTokens} cached`);
  }
  if (telemetry.stopped) {
    parts.push("Stopped");
  }

  return (
    <p className="mt-2 font-mono text-[12px] text-[var(--text-subtle)]">
      {parts.join(" · ")}
    </p>
  );
}

export function ChatWorkspace() {
  const {
    apiKey,
    isConnected,
    models,
    modelSource,
    selectedModel,
    setSelectedModel,
    openKeyModal,
    registerComposerFocus,
  } = useApiKey();

  const {
    playgroundMode,
    setPlaygroundMode,
    isParametersOpen,
    setIsParametersOpen,
    setIsMobileParamsOpen,
    systemPrompt,
    setSystemPrompt,
    isSystemRowOpen,
    setIsSystemRowOpen,
    messages,
    setMessages,
    composerDraft,
    setComposerDraft,
    composerImages,
    setComposerImages,
    hyperparameters,
    setHyperparameters,
    customTools,
    setLatestTelemetry,
    openCodeModal,
    applyPreset,
    clearConversation,
  } = useWorkspace();

  const [isStreaming, setIsStreaming] = useState(false);
  const [runError, setRunError] = useState<ParsedGroqError | null>(null);
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false);

  const composerRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const presetMenuRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    registerComposerFocus(() => {
      composerRef.current?.focus();
    });
  }, [registerComposerFocus]);

  useEffect(() => {
    if (!isPresetMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        presetMenuRef.current &&
        !presetMenuRef.current.contains(e.target as Node)
      ) {
        setIsPresetMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsPresetMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [isPresetMenuOpen]);

  const chatModels = useMemo(
    () =>
      models.filter((m) => isChatModel(m.id) && !isModelRetired(m.id)),
    [models]
  );

  const selectedModelMeta = useMemo(
    () => models.find((m) => m.id === selectedModel),
    [models, selectedModel]
  );
  const caps = useMemo(
    () => getModelCapabilities(selectedModel, selectedModelMeta),
    [selectedModel, selectedModelMeta]
  );
  const chatPresets = useMemo(
    () => PLAYGROUND_PRESETS.filter((p) => p.workspace === "chat"),
    []
  );

  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 4 * 1024 * 1024) {
      setRunError({
        status: 400,
        code: "bad_request",
        message: "Image exceeds the 4 MB base64 upload limit.",
      });
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setComposerImages((prev) => [...prev.slice(0, 2), reader.result as string]);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const executeRun = async (overrideMessages?: ChatMessage[]) => {
    if (!apiKey) {
      openKeyModal();
      return;
    }

    const baseMessages = overrideMessages ?? messages;
    const draftTrimmed = composerDraft.trim();
    const hasPendingUserInput =
      Boolean(draftTrimmed) || (caps.supportsVision && composerImages.length > 0);

    if (playgroundMode === "chat" && !hasPendingUserInput && baseMessages.length === 0) {
      composerRef.current?.focus();
      return;
    }

    // Build normalized request BEFORE clearing UI draft to catch schema errors cleanly
    const activeImages = caps.supportsVision ? [...composerImages] : [];
    const enabledChatTools = customTools.filter((t) => t.enabledInChat);
    const build = buildNormalizedChatSpec({
      model: selectedModel,
      modelMeta: selectedModelMeta,
      systemPrompt,
      messages: baseMessages,
      draftPrompt: hasPendingUserInput ? draftTrimmed : undefined,
      draftImages: hasPendingUserInput ? activeImages : undefined,
      hyperparameters,
      customTools:
        enabledChatTools.length > 0 && caps.supportsTools
          ? enabledChatTools
          : undefined,
    });

    if (build.schemaError) {
      setRunError({
        status: 400,
        code: "bad_request",
        message: `Structured Output JSON Schema error: ${build.schemaError}`,
      });
      if (window.innerWidth < 1024) {
        setIsMobileParamsOpen(true);
      } else {
        setIsParametersOpen(true);
      }
      return;
    }

    setRunError(null);

    // Optional Safety Pre-screen
    if (hyperparameters.safetyScreenEnabled && hasPendingUserInput && draftTrimmed) {
      const guardRes = await fetch("/api/groq/moderate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          prompt: draftTrimmed,
          model: "openai/gpt-oss-safeguard-20b",
        }),
      });
      if (guardRes.ok) {
        const guardData = await guardRes.json();
        if (guardData.safe === false) {
          setRunError({
            status: 400,
            code: "bad_request",
            message: `Safety pre-screen flagged prompt (${guardData.category || "Policy violation"}): ${guardData.reason}`,
          });
          return;
        }
      }
    }

    const nextHistory = [...baseMessages];
    const savedDraftOnFailure = composerDraft;
    const savedImagesOnFailure = composerImages;

    if (hasPendingUserInput) {
      nextHistory.push({
        id: makeId("usr"),
        role: "user",
        content: draftTrimmed,
        images: activeImages.length > 0 ? activeImages : undefined,
        createdAt: Date.now(),
      });
      setComposerDraft("");
      setComposerImages([]);
    }

    const assistantId = makeId("ast");
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    };

    setMessages([...nextHistory, placeholderAssistant]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const startTime = performance.now();

    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 30);

    try {
      const response = await fetch(build.localRoute, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify(build.spec.payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        const parsedErr = await parseErrorResponse(response);
        setRunError(parsedErr);
        // Restore draft so nothing is lost on an HTTP error before generation
        if (hasPendingUserInput) {
          setComposerDraft(savedDraftOnFailure);
          setComposerImages(savedImagesOnFailure);
          setMessages(baseMessages);
        } else {
          setMessages(nextHistory);
        }
        return;
      }

      if (hyperparameters.stream) {
        const result = await consumeGroqSseStream(response, controller.signal, {
          model: selectedModel,
          apiMode: hyperparameters.apiMode,
          startTime,
          onUpdate: (partial) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: partial.content,
                      reasoning: partial.reasoning || undefined,
                      tool_calls: partial.toolCalls,
                      executedTools: partial.executedTools,
                      telemetry: partial.telemetry,
                    }
                  : m
              )
            );
          },
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: result.content,
                  reasoning: result.reasoning || undefined,
                  tool_calls:
                    result.toolCalls.length > 0 ? result.toolCalls : undefined,
                  executedTools:
                    result.executedTools.length > 0
                      ? result.executedTools
                      : undefined,
                  telemetry: result.telemetry,
                  stopped: result.stopped,
                }
              : m
          )
        );
        setLatestTelemetry(result.telemetry);
      } else {
        const data = await response.json();
        const totalMs = Math.round(performance.now() - startTime);
        const isResp = hyperparameters.apiMode === "responses";

        let contentText = "";
        let reasoningText = "";

        if (isResp) {
          if (typeof data?.output_text === "string") {
            contentText = data.output_text;
          } else if (Array.isArray(data?.output)) {
            for (const item of data.output) {
              if (item?.type === "message" && Array.isArray(item.content)) {
                contentText += item.content
                  .map((c: { text?: string }) => c.text || "")
                  .join("");
              } else if (item?.type === "reasoning" && Array.isArray(item.summary)) {
                reasoningText += item.summary
                  .map((s: { text?: string }) => s.text || "")
                  .join("\n");
              }
            }
          }
        } else {
          const msgObj = data?.choices?.[0]?.message;
          contentText = msgObj?.content || "";
          reasoningText = msgObj?.reasoning || "";
        }

        const usage = data?.usage || {};
        const completionTokens = usage.completion_tokens ?? usage.output_tokens;
        const promptTokens = usage.prompt_tokens ?? usage.input_tokens;
        const telemetry: RunTelemetry = {
          model: selectedModel,
          totalMs,
          promptTokens,
          completionTokens,
          totalTokens: usage.total_tokens,
          cachedTokens:
            usage.prompt_tokens_details?.cached_tokens ??
            usage.input_tokens_details?.cached_tokens,
          tokensPerSecond:
            completionTokens && usage.completion_time > 0
              ? Math.round(completionTokens / usage.completion_time)
              : undefined,
        };

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: contentText,
                  reasoning: reasoningText || undefined,
                  telemetry,
                }
              : m
          )
        );
        setLatestTelemetry(telemetry);
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        const elapsed = Math.round(performance.now() - startTime);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  stopped: true,
                  telemetry: m.telemetry
                    ? { ...m.telemetry, stopped: true }
                    : { model: selectedModel, totalMs: elapsed, stopped: true },
                }
              : m
          )
        );
      } else {
        setRunError({
          status: 0,
          code: "network_error",
          message:
            err instanceof Error
              ? err.message
              : "Network error reaching /api/groq.",
        });
        if (hasPendingUserInput) {
          setComposerDraft(savedDraftOnFailure);
          setComposerImages(savedImagesOnFailure);
          setMessages(baseMessages);
        } else {
          setMessages(nextHistory);
        }
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleStudioAddTurn = (role: "user" | "assistant") => {
    setMessages((prev) => [
      ...prev,
      {
        id: makeId(role === "user" ? "usr" : "ast"),
        role,
        content: "",
        createdAt: Date.now(),
      },
    ]);
  };

  const handleStudioUpdateTurn = (
    id: string,
    patch: Partial<Pick<ChatMessage, "role" | "content">>
  ) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleStudioDeleteTurn = (id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex items-center gap-2 min-w-0">
          {/* Chat / Studio mode switcher */}
          <div
            role="tablist"
            aria-label="Conversation mode"
            className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5"
          >
            {(["chat", "studio"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={playgroundMode === mode}
                onClick={() => setPlaygroundMode(mode)}
                className={`rounded-md px-2.5 py-1 text-[14px] font-medium capitalize transition-colors ${
                  playgroundMode === mode
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Single Model Selector */}
          <div className="min-w-0">
            <label htmlFor="chat-model-select" className="sr-only">
              Select inference model
            </label>
            <select
              id="chat-model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="h-8 max-w-[180px] sm:max-w-[290px] truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[13px] text-[var(--text-ink)]"
            >
              {chatModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
              {!chatModels.some((m) => m.id === selectedModel) && (
                <option value={selectedModel}>{selectedModel}</option>
              )}
            </select>
          </div>

          {modelSource === "live" && (
            <span className="hidden xl:inline font-mono text-[11px] text-[var(--text-subtle)]">
              live catalog
            </span>
          )}
        </div>

        {/* Single View code + Clear + Parameters */}
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearConversation}
              disabled={isStreaming}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[14px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)] disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="sr-only sm:not-sr-only">Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openCodeModal(null)}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
          >
            <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>View code</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setIsMobileParamsOpen((o) => !o);
              } else {
                setIsParametersOpen((o) => !o);
              }
            }}
            aria-expanded={isParametersOpen}
            className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[14px] font-medium transition-colors ${
              isParametersOpen
                ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-ink)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only">Parameters</span>
          </button>
        </div>
      </div>

      {/* Single Expandable System Instruction Row */}
      <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 sm:px-5">
        <button
          type="button"
          onClick={() => setIsSystemRowOpen((o) => !o)}
          aria-expanded={isSystemRowOpen}
          className="flex h-10 w-full items-center gap-2 text-left text-[14px]"
        >
          {isSystemRowOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
          )}
          <span className="shrink-0 font-mono text-xs font-semibold uppercase tracking-wide text-[var(--text-subtle)]">
            System
          </span>
          <span className="min-w-0 flex-1 truncate text-[14px] text-[var(--text-muted)]">
            {systemPrompt.trim() || "Optional system instruction"}
          </span>
        </button>

        {isSystemRowOpen && (
          <div className="pb-3">
            <label htmlFor="system-instruction-input" className="sr-only">
              System instruction
            </label>
            <textarea
              id="system-instruction-input"
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Set model role, constraints, or tone..."
              className="w-full max-w-[72ch] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] leading-relaxed text-[var(--text-ink)] placeholder:text-[var(--text-subtle)]"
            />
          </div>
        )}
      </div>

      {/* Warning if selected model was retired */}
      {caps.isRetired && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-[14px] text-amber-900 dark:text-amber-200">
          <span>
            Selected model <code className="font-mono">{selectedModel}</code> is
            retired on GroqCloud.
          </span>
          <button
            type="button"
            onClick={() => setSelectedModel(pickPreferredChatModel(models))}
            className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-medium text-white"
          >
            Switch to active model
          </button>
        </div>
      )}

      {/* Main Conversation / Studio Scroll Area */}
      <div className="flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        <div className="mx-auto max-w-[72ch] space-y-6">
          {/* Chat Mode: Empty First Minute */}
          {playgroundMode === "chat" && messages.length === 0 && (
            <div className="py-10 sm:py-16">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-ink)]">
                Run a prompt on Groq
              </h1>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--text-muted)]">
                Draft a prompt below, adjust parameters in the inspector, or pick an example to populate the editor.
              </p>

              <div className="relative mt-5 inline-block" ref={presetMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsPresetMenuOpen((o) => !o)}
                  aria-expanded={isPresetMenuOpen}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-[14px] font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>Try a prompt</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                </button>

                {isPresetMenuOpen && (
                  <div className="mt-2 w-[300px] sm:w-[380px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                    {chatPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          applyPreset(preset);
                          setIsPresetMenuOpen(false);
                          window.requestAnimationFrame(() =>
                            composerRef.current?.focus()
                          );
                        }}
                        className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium text-[var(--text-ink)]">
                            {preset.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-subtle)]">
                            {preset.model.split("/").pop()}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {preset.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Chat Mode: Conversation Turns */}
          {playgroundMode === "chat" &&
            messages.map((msg) => (
              <article
                key={msg.id}
                className={
                  msg.role === "user"
                    ? "rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5"
                    : "px-1 py-1"
                }
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                    {msg.role}
                  </span>
                </div>

                {msg.images && msg.images.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {msg.images.map((src, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={i}
                        src={src}
                        alt={`Attached input ${i + 1}`}
                        className="max-h-40 rounded-lg border border-[var(--border-hairline)] object-contain"
                      />
                    ))}
                  </div>
                )}

                {msg.reasoning && (
                  <details className="mb-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
                    <summary className="cursor-pointer select-none font-mono text-xs text-[var(--text-muted)]">
                      Reasoning trace
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--text-muted)]">
                      {msg.reasoning}
                    </p>
                  </details>
                )}

                {msg.executedTools && msg.executedTools.length > 0 && (
                  <details className="mb-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                    <summary className="cursor-pointer select-none font-mono text-xs text-[var(--text-muted)]">
                      Built-in tools ({msg.executedTools.length})
                    </summary>
                    <pre className="mt-2 overflow-x-auto font-mono text-xs text-[var(--text-muted)]">
                      {JSON.stringify(msg.executedTools, null, 2)}
                    </pre>
                  </details>
                )}

                <div className="whitespace-pre-wrap text-[16px] leading-[1.6] text-[var(--text-ink)]">
                  {msg.content ||
                    (isStreaming && msg.role === "assistant" ? (
                      <span className="inline-flex items-center gap-1.5 text-[14px] text-[var(--text-subtle)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating…
                      </span>
                    ) : (
                      ""
                    ))}
                </div>

                {msg.tool_calls && msg.tool_calls.length > 0 && (
                  <pre className="mt-3 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-ink)]">
                    {JSON.stringify(msg.tool_calls, null, 2)}
                  </pre>
                )}

                {msg.role === "assistant" && (
                  <TelemetryLine telemetry={msg.telemetry} />
                )}
              </article>
            ))}

          {/* Studio Mode: Structured Editable Multi-Turn List */}
          {playgroundMode === "studio" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[14px] text-[var(--text-muted)]">
                  Edit any turn below, insert assistant few-shot replies, and run the whole conversation.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStudioAddTurn("user")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add User</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStudioAddTurn("assistant")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Assistant</span>
                  </button>
                </div>
              </div>

              {messages.length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center text-[14px] text-[var(--text-muted)]">
                  No turns yet. Add User/Assistant turns above or type in the composer below.
                </div>
              )}

              {messages.map((turn, idx) => (
                <div
                  key={turn.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`studio-role-${turn.id}`}
                        className="sr-only"
                      >
                        Turn {idx + 1} role
                      </label>
                      <select
                        id={`studio-role-${turn.id}`}
                        value={turn.role === "assistant" ? "assistant" : "user"}
                        onChange={(e) =>
                          handleStudioUpdateTurn(turn.id, {
                            role: e.target.value as "user" | "assistant",
                          })
                        }
                        className="h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-mono text-xs font-semibold uppercase text-[var(--text-ink)]"
                      >
                        <option value="user">user</option>
                        <option value="assistant">assistant</option>
                      </select>
                      <span className="font-mono text-xs text-[var(--text-subtle)]">
                        Turn {idx + 1}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStudioDeleteTurn(turn.id)}
                      aria-label={`Delete turn ${idx + 1}`}
                      className="rounded p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-elevated)] hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <textarea
                    rows={Math.max(2, Math.min(8, turn.content.split("\n").length + 1))}
                    value={turn.content}
                    onChange={(e) =>
                      handleStudioUpdateTurn(turn.id, { content: e.target.value })
                    }
                    placeholder={`Enter ${turn.role} message…`}
                    aria-label={`Turn ${idx + 1} message`}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[16px] leading-[1.6] text-[var(--text-ink)] placeholder:text-[var(--text-subtle)]"
                  />

                  {turn.role === "assistant" && (
                    <TelemetryLine telemetry={turn.telemetry} />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Error Recovery Banner */}
          {runError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-[14px] text-red-800 dark:text-red-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <p>{runError.message}</p>
                  <div className="flex flex-wrap gap-2">
                    {runError.code === "unauthorized" && (
                      <button
                        type="button"
                        onClick={openKeyModal}
                        className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Update API key
                      </button>
                    )}
                    {runError.code === "rate_limited" && (
                      <button
                        type="button"
                        onClick={() =>
                          setHyperparameters((p) => ({ ...p, serviceTier: "flex" }))
                        }
                        className="rounded-md border border-current px-2.5 py-1 text-xs font-medium"
                      >
                        Switch to Flex tier
                      </button>
                    )}
                    {runError.code === "flex_capacity" && (
                      <button
                        type="button"
                        onClick={() =>
                          setHyperparameters((p) => ({
                            ...p,
                            serviceTier: "on_demand",
                          }))
                        }
                        className="rounded-md border border-current px-2.5 py-1 text-xs font-medium"
                      >
                        Switch to on_demand
                      </button>
                    )}
                    {(runError.code === "bad_request" ||
                      runError.code === "model_not_found") && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsParametersOpen(true);
                          setIsMobileParamsOpen(true);
                        }}
                        className="rounded-md border border-current px-2.5 py-1 text-xs font-medium"
                      >
                        Inspect parameters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void executeRun()}
                      className="rounded-md border border-current px-2.5 py-1 text-xs font-medium"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setRunError(null)}
                      className="px-2 py-1 text-xs opacity-80 hover:opacity-100"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Bottom Sticky Composer — Always reachable at 375px with keyboard */}
      <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-3 sm:px-6">
        <div className="mx-auto max-w-[72ch] space-y-2">
          {composerImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {composerImages.map((src, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`Draft attachment ${i + 1}`}
                    className="h-14 w-14 rounded-lg border border-[var(--border-hairline)] object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove attached image"
                    onClick={() =>
                      setComposerImages((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--text-ink)] text-xs text-[var(--bg-surface)]"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 focus-within:border-[var(--border-strong)]">
            <label htmlFor="chat-composer-input" className="sr-only">
              Prompt
            </label>
            <textarea
              ref={composerRef}
              id="chat-composer-input"
              rows={2}
              value={composerDraft}
              onChange={(e) => setComposerDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  if (isStreaming) {
                    handleStop();
                  } else if (!isConnected) {
                    openKeyModal();
                  } else {
                    void executeRun();
                  }
                }
              }}
              placeholder={
                playgroundMode === "studio"
                  ? "Optional next user turn, or run existing turns..."
                  : "Write a prompt..."
              }
              className="max-h-44 min-h-[52px] w-full resize-y bg-transparent px-2 py-1 text-[16px] leading-[1.6] text-[var(--text-ink)] placeholder:text-[var(--text-subtle)] focus:outline-none"
            />

            <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                {caps.supportsVision && (
                  <>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Image</span>
                    </button>
                  </>
                )}
                <span className="hidden sm:inline font-mono text-xs text-[var(--text-subtle)]">
                  Cmd/Ctrl+Enter
                </span>
              </div>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : !isConnected ? (
                <button
                  type="button"
                  onClick={openKeyModal}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  Connect API key
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void executeRun()}
                  disabled={
                    playgroundMode === "chat"
                      ? !composerDraft.trim() && composerImages.length === 0 && messages.length === 0
                      : messages.length === 0 && !composerDraft.trim()
                  }
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
                >
                  Run
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
