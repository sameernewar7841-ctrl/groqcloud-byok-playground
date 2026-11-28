"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { validateJsonSchemaInput } from "@/lib/groq-request";
import { getModelCapabilities } from "@/lib/models";
import { ReasoningEffort, ReasoningFormat, ServiceTier, StructuredOutputMode } from "@/types/groq";

export function ParametersPanel() {
  const { selectedModel, models } = useApiKey();
  const {
    isParametersOpen,
    setIsParametersOpen,
    isMobileParamsOpen,
    setIsMobileParamsOpen,
    hyperparameters,
    setHyperparameters,
    resetHyperparameters,
  } = useWorkspace();

  const [stopDraft, setStopDraft] = useState("");

  useEffect(() => {
    if (!isMobileParamsOpen) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileParamsOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [isMobileParamsOpen, setIsMobileParamsOpen]);

  const modelMeta = models.find((m) => m.id === selectedModel);
  const caps = getModelCapabilities(selectedModel, modelMeta);
  const schemaCheck =
    hyperparameters.structuredOutputMode === "json_schema"
      ? validateJsonSchemaInput(hyperparameters.jsonSchemaConfig.schema)
      : null;

  const clampedMaxTokens = Math.min(hyperparameters.maxTokens, caps.maxOutputTokens);

  const handleAddStop = () => {
    const clean = stopDraft.trim();
    if (!clean) return;
    if (hyperparameters.stopSequences.length >= 4) return;
    if (!hyperparameters.stopSequences.includes(clean)) {
      setHyperparameters((prev) => ({
        ...prev,
        stopSequences: [...prev.stopSequences, clean],
      }));
    }
    setStopDraft("");
  };

  const panelBody = (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4">
        <span className="text-[14px] font-semibold text-[var(--text-ink)]">
          Parameters
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetHyperparameters}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsMobileParamsOpen(false);
              setIsParametersOpen(false);
            }}
            aria-label="Close parameters panel"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-[14px]">
        {/* Model capacity summary */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
          <p className="truncate font-mono text-xs font-medium text-[var(--text-ink)]">
            {selectedModel}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-subtle)]">
            Context {caps.contextWindow.toLocaleString()} · Max output{" "}
            {caps.maxOutputTokens.toLocaleString()}
          </p>
        </div>

        {/* Execution / Delivery */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="param-stream"
              className="text-[14px] font-medium text-[var(--text-ink)]"
            >
              Stream
            </label>
            <input
              id="param-stream"
              type="checkbox"
              checked={hyperparameters.stream}
              onChange={(e) =>
                setHyperparameters((p) => ({ ...p, stream: e.target.checked }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <span className="block text-[14px] font-medium text-[var(--text-ink)]">
              API endpoint
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
              {(["chat", "responses"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    setHyperparameters((p) => ({ ...p, apiMode: mode }))
                  }
                  className={`rounded-md py-1 text-xs font-medium transition-colors ${
                    hyperparameters.apiMode === mode
                      ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                  }`}
                >
                  {mode === "chat" ? "Chat" : "Responses"}
                </button>
              ))}
            </div>
          </div>

          {hyperparameters.apiMode === "chat" && (
            <div>
              <label
                htmlFor="param-service-tier"
                className="block text-[14px] font-medium text-[var(--text-ink)]"
              >
                Service tier
              </label>
              <select
                id="param-service-tier"
                value={hyperparameters.serviceTier}
                onChange={(e) =>
                  setHyperparameters((p) => ({
                    ...p,
                    serviceTier: e.target.value as ServiceTier,
                  }))
                }
                className="mt-1.5 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)]"
              >
                <option value="on_demand">on_demand (Standard)</option>
                <option value="flex">flex (Higher throughput, 498 under load)</option>
                <option value="auto">auto (Prefer on-demand, fallback flex)</option>
              </select>
            </div>
          )}
        </section>

        {/* Reasoning */}
        <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-medium text-[var(--text-ink)]">
              Reasoning
            </span>
            {!caps.supportsReasoning && (
              <span className="text-xs text-[var(--text-subtle)]">
                Not supported by model
              </span>
            )}
          </div>

          {caps.supportsReasoning && (
            <>
              <div>
                <label
                  htmlFor="param-reasoning-effort"
                  className="block text-xs text-[var(--text-muted)]"
                >
                  Effort
                </label>
                <div
                  id="param-reasoning-effort"
                  className="mt-1.5 flex flex-wrap gap-1"
                >
                  {caps.reasoningEfforts.map((effort) => (
                    <button
                      key={effort}
                      type="button"
                      onClick={() =>
                        setHyperparameters((p) => ({
                          ...p,
                          reasoningEffort: effort as ReasoningEffort,
                        }))
                      }
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs ${
                        hyperparameters.reasoningEffort === effort
                          ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-medium"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                      }`}
                    >
                      {effort}
                    </button>
                  ))}
                </div>
              </div>

              {caps.supportsReasoningFormat &&
                hyperparameters.apiMode === "chat" && (
                  <div>
                    <label
                      htmlFor="param-reasoning-format"
                      className="block text-xs text-[var(--text-muted)]"
                    >
                      Format
                    </label>
                    <select
                      id="param-reasoning-format"
                      value={hyperparameters.reasoningFormat}
                      onChange={(e) =>
                        setHyperparameters((p) => ({
                          ...p,
                          reasoningFormat: e.target.value as ReasoningFormat,
                        }))
                      }
                      className="mt-1 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-mono text-xs text-[var(--text-ink)]"
                    >
                      <option value="parsed">parsed</option>
                      <option value="raw">raw</option>
                      <option value="hidden">hidden</option>
                    </select>
                  </div>
                )}
            </>
          )}
        </section>

        {/* Built-in tools (GPT-OSS only) */}
        <section className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-medium text-[var(--text-ink)]">
              Built-in tools
            </span>
            {!caps.supportsBuiltInTools && (
              <span className="text-xs text-[var(--text-subtle)]">
                GPT-OSS only
              </span>
            )}
          </div>

          <label className="flex items-center justify-between text-[14px] text-[var(--text-muted)]">
            <span>Browser Search</span>
            <input
              type="checkbox"
              disabled={!caps.supportsBuiltInTools}
              checked={hyperparameters.browserSearchEnabled}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  browserSearchEnabled: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </label>

          <label className="flex items-center justify-between text-[14px] text-[var(--text-muted)]">
            <span>Code Interpreter</span>
            <input
              type="checkbox"
              disabled={!caps.supportsBuiltInTools}
              checked={hyperparameters.codeInterpreterEnabled}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  codeInterpreterEnabled: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </label>
        </section>

        {/* Structured Outputs */}
        {hyperparameters.apiMode === "chat" && (
          <section className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
            <label
              htmlFor="param-structured-output"
              className="block text-[14px] font-medium text-[var(--text-ink)]"
            >
              Structured output
            </label>
            <select
              id="param-structured-output"
              value={hyperparameters.structuredOutputMode}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  structuredOutputMode: e.target.value as StructuredOutputMode,
                }))
              }
              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)]"
            >
              <option value="off">Off</option>
              <option value="json_mode">JSON Object Mode</option>
              <option value="json_schema">JSON Schema (Structured)</option>
            </select>

            {hyperparameters.structuredOutputMode === "json_schema" && (
              <div className="space-y-2 pt-1">
                {!caps.supportsJsonSchema && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {selectedModel} is outside Groq&apos;s strict{" "}
                    <code>json_schema</code> list; consider{" "}
                    <code>llama-4-scout</code>, <code>gpt-oss</code>, or{" "}
                    <code>qwen3</code>.
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Schema name"
                    value={hyperparameters.jsonSchemaConfig.name}
                    onChange={(e) =>
                      setHyperparameters((p) => ({
                        ...p,
                        jsonSchemaConfig: {
                          ...p.jsonSchemaConfig,
                          name: e.target.value,
                        },
                      }))
                    }
                    placeholder="schema_name"
                    className="h-8 min-w-0 flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-mono text-xs text-[var(--text-ink)]"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <input
                      type="checkbox"
                      checked={hyperparameters.jsonSchemaConfig.strict}
                      onChange={(e) =>
                        setHyperparameters((p) => ({
                          ...p,
                          jsonSchemaConfig: {
                            ...p.jsonSchemaConfig,
                            strict: e.target.checked,
                          },
                        }))
                      }
                      className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                    />
                    strict
                  </label>
                </div>

                <textarea
                  aria-label="JSON Schema definition"
                  rows={7}
                  value={hyperparameters.jsonSchemaConfig.schema}
                  onChange={(e) =>
                    setHyperparameters((p) => ({
                      ...p,
                      jsonSchemaConfig: {
                        ...p.jsonSchemaConfig,
                        schema: e.target.value,
                      },
                    }))
                  }
                  spellCheck={false}
                  className={`w-full rounded-md border bg-[var(--bg-canvas)] p-2 font-mono text-xs text-[var(--text-ink)] ${
                    schemaCheck && !schemaCheck.valid
                      ? "border-red-500"
                      : "border-[var(--border-hairline)]"
                  }`}
                />
                {schemaCheck && !schemaCheck.valid && (
                  <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                    {schemaCheck.error}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* Sampling */}
        <section className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
          <div>
            <div className="flex items-center justify-between text-[14px]">
              <label htmlFor="param-temp" className="font-medium text-[var(--text-ink)]">
                Temperature
              </label>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {hyperparameters.temperature.toFixed(2)}
              </span>
            </div>
            <input
              id="param-temp"
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={hyperparameters.temperature}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  temperature: Number(e.target.value),
                }))
              }
              className="mt-1 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[14px]">
              <label htmlFor="param-max-tokens" className="font-medium text-[var(--text-ink)]">
                Max completion tokens
              </label>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {clampedMaxTokens}
              </span>
            </div>
            <input
              id="param-max-tokens"
              type="range"
              min={1}
              max={caps.maxOutputTokens}
              step={Math.max(1, Math.floor(caps.maxOutputTokens / 128))}
              value={clampedMaxTokens}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  maxTokens: Number(e.target.value),
                }))
              }
              className="mt-1 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[14px]">
              <label htmlFor="param-top-p" className="font-medium text-[var(--text-ink)]">
                Top P
              </label>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {hyperparameters.topP.toFixed(2)}
              </span>
            </div>
            <input
              id="param-top-p"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={hyperparameters.topP}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  topP: Number(e.target.value),
                }))
              }
              className="mt-1 w-full accent-[var(--accent-primary)]"
            />
          </div>

          {/* Stop sequences */}
          <div>
            <label
              htmlFor="param-stop-seq"
              className="block text-[14px] font-medium text-[var(--text-ink)]"
            >
              Stop sequences
            </label>
            <div className="mt-1.5 flex gap-1.5">
              <input
                id="param-stop-seq"
                type="text"
                value={stopDraft}
                onChange={(e) => setStopDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddStop();
                  }
                }}
                placeholder="Type and press Enter"
                className="h-8 min-w-0 flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-mono text-xs text-[var(--text-ink)]"
              />
              <button
                type="button"
                onClick={handleAddStop}
                className="h-8 rounded-md border border-[var(--border-hairline)] px-2.5 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-elevated)]"
              >
                Add
              </button>
            </div>
            {hyperparameters.stopSequences.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {hyperparameters.stopSequences.map((seq) => (
                  <span
                    key={seq}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-xs"
                  >
                    {seq}
                    <button
                      type="button"
                      aria-label={`Remove stop sequence ${seq}`}
                      onClick={() =>
                        setHyperparameters((p) => ({
                          ...p,
                          stopSequences: p.stopSequences.filter((s) => s !== seq),
                        }))
                      }
                      className="text-[var(--text-subtle)] hover:text-[var(--text-ink)]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Seed & Prefill */}
          <div>
            <label
              htmlFor="param-seed"
              className="block text-[14px] font-medium text-[var(--text-ink)]"
            >
              Seed (optional)
            </label>
            <input
              id="param-seed"
              type="number"
              value={hyperparameters.seed ?? ""}
              onChange={(e) => {
                const raw = e.target.value.trim();
                setHyperparameters((p) => ({
                  ...p,
                  seed: raw === "" ? undefined : Number.parseInt(raw, 10),
                }));
              }}
              placeholder="Random"
              className="mt-1.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-[14px] text-[var(--text-ink)]">
              <span className="font-medium">Assistant prefill</span>
              <input
                type="checkbox"
                checked={hyperparameters.assistantPrefillEnabled}
                onChange={(e) =>
                  setHyperparameters((p) => ({
                    ...p,
                    assistantPrefillEnabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            {hyperparameters.assistantPrefillEnabled && (
              <input
                type="text"
                aria-label="Assistant prefill text"
                value={hyperparameters.assistantPrefill}
                onChange={(e) =>
                  setHyperparameters((p) => ({
                    ...p,
                    assistantPrefill: e.target.value,
                  }))
                }
                placeholder='e.g. {"answer":'
                className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
              />
            )}
          </div>

          <label className="flex items-center justify-between pt-1 text-[14px] text-[var(--text-muted)]">
            <span>Pre-screen prompts with Safety</span>
            <input
              type="checkbox"
              checked={hyperparameters.safetyScreenEnabled}
              onChange={(e) =>
                setHyperparameters((p) => ({
                  ...p,
                  safetyScreenEnabled: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
        </section>
      </div>
    </div>
  );

  const showDesktop = isParametersOpen;
  const showMobile = isMobileParamsOpen;

  if (!showDesktop && !showMobile) return null;

  return (
    <div
      className={`${
        showMobile
          ? "fixed inset-0 z-50 flex justify-end bg-black/45"
          : "hidden"
      } ${
        showDesktop
          ? "lg:static lg:inset-auto lg:z-auto lg:flex lg:bg-transparent"
          : "lg:hidden"
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setIsMobileParamsOpen(false);
      }}
    >
      <aside
        aria-label="Model parameters"
        className="h-full w-full max-w-[340px] lg:w-[320px] xl:w-[340px] shrink-0 border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl lg:shadow-none"
      >
        {panelBody}
      </aside>
    </div>
  );
}
