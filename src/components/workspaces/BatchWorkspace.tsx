"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Code2,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { parseErrorResponse } from "@/lib/groq-client";
import { isChatModel, isModelRetired } from "@/lib/models";

interface BatchItem {
  id: string;
  status: string;
  endpoint: string;
  output_file_id?: string;
  error_file_id?: string;
  created_at?: number;
}

export function BatchWorkspace() {
  const { apiKey, isConnected, models, selectedModel, openKeyModal } =
    useApiKey();
  const { hyperparameters, setHyperparameters, openCodeModal, setActiveWorkspace } =
    useWorkspace();

  const chatModels = useMemo(
    () => models.filter((m) => isChatModel(m.id) && !isModelRetired(m.id)),
    [models]
  );

  const [subTab, setSubTab] = useState<"batch" | "flex" | "lora">("batch");
  const [batchModel, setBatchModel] = useState(
    chatModels[0]?.id || "openai/gpt-oss-20b"
  );
  const [jsonlLines, setJsonlLines] = useState(
    () =>
      `${JSON.stringify({
        custom_id: "req-1",
        method: "POST",
        url: "/v1/chat/completions",
        body: {
          model: "openai/gpt-oss-20b",
          messages: [{ role: "user", content: "List 3 benefits of HTTP caching." }],
        },
      })}\n${JSON.stringify({
        custom_id: "req-2",
        method: "POST",
        url: "/v1/chat/completions",
        body: {
          model: "openai/gpt-oss-20b",
          messages: [{ role: "user", content: "Define idempotency in REST APIs." }],
        },
      })}`
  );
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchBatches = useCallback(async () => {
    if (!apiKey) return;
    setIsLoadingBatches(true);
    setListError(null);
    try {
      const res = await fetch("/api/groq/batches", {
        headers: { "x-groq-api-key": apiKey },
      });
      if (res.ok) {
        const data = await res.json();
        setBatches(Array.isArray(data?.data) ? data.data : []);
      } else {
        const parsed = await parseErrorResponse(res);
        setBatches([]);
        setListError(parsed.message);
      }
    } finally {
      setIsLoadingBatches(false);
    }
  }, [apiKey]);

  useEffect(() => {
    if (!isConnected || subTab !== "batch" || !apiKey) return;
    let active = true;
    fetch("/api/groq/batches", {
      headers: { "x-groq-api-key": apiKey },
    })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setListError(null);
            setBatches(Array.isArray(data?.data) ? data.data : []);
          }
        } else {
          const parsed = await parseErrorResponse(res);
          if (active) {
            setBatches([]);
            setListError(parsed.message);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isConnected, subTab, apiKey]);

  const handleCreateBatch = async () => {
    if (!apiKey) {
      openKeyModal();
      return;
    }
    setError(null);

    // Validate each line of JSONL locally before upload
    const lines = jsonlLines
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      try {
        JSON.parse(lines[i]);
      } catch (err) {
        setError(
          `JSONL syntax error on line ${i + 1}: ${
            err instanceof Error ? err.message : "Invalid JSON"
          }`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const fileBlob = new Blob([lines.join("\n")], {
        type: "application/jsonl",
      });
      const formData = new FormData();
      formData.append(
        "file",
        new File([fileBlob], "batch-requests.jsonl", { type: "application/jsonl" })
      );
      formData.append("purpose", "batch");

      const uploadRes = await fetch("/api/groq/files", {
        method: "POST",
        headers: { "x-groq-api-key": apiKey },
        body: formData,
      });
      if (!uploadRes.ok) {
        const parsed = await parseErrorResponse(uploadRes);
        setError(parsed.message);
        return;
      }
      const uploaded = await uploadRes.json();

      const batchRes = await fetch("/api/groq/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          input_file_id: uploaded.id,
          endpoint: "/v1/chat/completions",
          completion_window: "24h",
        }),
      });
      if (!batchRes.ok) {
        const parsed = await parseErrorResponse(batchRes);
        setError(parsed.message);
        return;
      }

      await fetchBatches();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch submission failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fixed authenticated file download (prevents 401 from bare <a> links)
  const handleDownloadOutput = async (fileId: string) => {
    if (!apiKey) {
      openKeyModal();
      return;
    }
    setError(null);
    const res = await fetch(`/api/groq/files/${fileId}/content`, {
      headers: { "x-groq-api-key": apiKey },
    });
    if (!res.ok) {
      const parsed = await parseErrorResponse(res);
      setError(parsed.message);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileId}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCancelBatch = async (batchId: string) => {
    if (!apiKey) return;
    await fetch(`/api/groq/batches/${batchId}/cancel`, {
      method: "POST",
      headers: { "x-groq-api-key": apiKey },
    });
    await fetchBatches();
  };

  const applyModelToJsonl = (nextModel: string) => {
    setBatchModel(nextModel);
    const updated = jsonlLines
      .split("\n")
      .map((line) => {
        if (!line.trim()) return line;
        try {
          const obj = JSON.parse(line);
          if (obj.body) obj.body.model = nextModel;
          return JSON.stringify(obj);
        } catch {
          return line;
        }
      })
      .join("\n");
    setJsonlLines(updated);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
          {(
            [
              { id: "batch", label: "Batch jobs" },
              { id: "flex", label: "Flex tier" },
              { id: "lora", label: "LoRA simulation" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[14px] font-medium ${
                subTab === tab.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            openCodeModal({
              title: subTab === "flex" ? "Flex Service Tier" : "Batch Job Request",
              endpointPath:
                subTab === "flex"
                  ? "/openai/v1/chat/completions"
                  : "/openai/v1/batches",
              upstreamUrl:
                subTab === "flex"
                  ? "https://api.groq.com/openai/v1/chat/completions"
                  : "https://api.groq.com/openai/v1/batches",
              method: "POST",
              model: selectedModel,
              bodyType: "json",
              payload:
                subTab === "flex"
                  ? {
                      model: selectedModel,
                      service_tier: "flex",
                      messages: [{ role: "user", content: "Hello!" }],
                    }
                  : {
                      input_file_id: "file_abc123",
                      endpoint: "/v1/chat/completions",
                      completion_window: "24h",
                    },
              pythonMethod: "chat",
            })
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] font-medium text-[var(--text-ink)]"
        >
          <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span>View code</span>
        </button>
      </div>

      <div className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6">
        {subTab === "batch" && (
          <div className="grid gap-5 lg:grid-cols-12">
            <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
                  JSONL manifest
                </h2>
                <select
                  aria-label="Target batch model"
                  value={batchModel}
                  onChange={(e) => applyModelToJsonl(e.target.value)}
                  className="h-8 max-w-[240px] truncate rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-mono text-xs text-[var(--text-ink)]"
                >
                  {chatModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                aria-label="JSONL batch requests"
                rows={10}
                value={jsonlLines}
                onChange={(e) => setJsonlLines(e.target.value)}
                spellCheck={false}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-xs leading-relaxed text-[var(--text-ink)]"
              />

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {!isConnected ? (
                <button
                  type="button"
                  onClick={openKeyModal}
                  className="inline-flex h-9 items-center rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white"
                >
                  Connect API key
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCreateBatch}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isSubmitting ? "Submitting…" : "Upload & create batch"}</span>
                </button>
              )}
            </section>

            <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
                  Submitted batches
                </h2>
                <button
                  type="button"
                  disabled={!isConnected || isLoadingBatches}
                  onClick={fetchBatches}
                  className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] px-2 text-xs text-[var(--text-muted)] disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Refresh</span>
                </button>
              </div>

              {listError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {listError}
                    {listError.toLowerCase().includes("plan")
                      ? " (Batch API requires an eligible Groq plan.)"
                      : ""}
                  </span>
                </div>
              ) : batches.length === 0 ? (
                <p className="py-8 text-[14px] text-[var(--text-subtle)]">
                  {isConnected
                    ? "No batch jobs found for this API key."
                    : "Connect your Groq API key to inspect or create 24h batch jobs."}
                </p>
              ) : (
                <div className="space-y-2">
                  {batches.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono font-semibold text-[var(--text-ink)]">
                          {b.id}
                        </p>
                        <p className="font-mono text-[var(--text-subtle)]">
                          {b.status} · {b.endpoint}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {b.output_file_id && (
                          <button
                            type="button"
                            onClick={() => handleDownloadOutput(b.output_file_id!)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] px-2 text-[var(--text-ink)]"
                          >
                            <Download className="h-3 w-3" />
                            <span>Output</span>
                          </button>
                        )}
                        {["validating", "in_progress"].includes(b.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelBatch(b.id)}
                            className="h-7 rounded border border-[var(--border-hairline)] px-2 text-red-600"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {subTab === "flex" && (
          <section className="max-w-[72ch] space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-base font-semibold text-[var(--text-ink)]">
              Flex processing tier (<code>service_tier: &quot;flex&quot;</code>)
            </h2>
            <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">
              Groq Flex tier trades guaranteed capacity for much higher rate limits when spare capacity is available. When capacity is saturated, requests return HTTP{" "}
              <code className="font-mono">498</code> — handle it by backing off or falling back to{" "}
              <code className="font-mono">service_tier: &quot;auto&quot;</code>.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setHyperparameters((p) => ({ ...p, serviceTier: "flex" }));
                  setActiveWorkspace("chat");
                }}
                className="inline-flex h-9 items-center rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white"
              >
                Enable flex in Chat ({hyperparameters.serviceTier === "flex" ? "active" : "switch"})
              </button>
            </div>
          </section>
        )}

        {subTab === "lora" && (
          <section className="max-w-[72ch] space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="inline-block rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-xs text-[var(--text-muted)]">
              Workflow guide
            </div>
            <h2 className="text-base font-semibold text-[var(--text-ink)]">
              Prompt-guided specialization vs LoRA fine-tuning
            </h2>
            <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">
              Self-service BYOK keys call Groq&apos;s hosted base models (custom LoRA weights are managed separately under Enterprise accounts). Use Studio mode in{" "}
              <button
                type="button"
                onClick={() => setActiveWorkspace("chat")}
                className="underline text-[var(--accent-primary)]"
              >
                Chat &amp; Studio
              </button>{" "}
              with few-shot Assistant turns to prototype domain adaptation directly on any active model.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
