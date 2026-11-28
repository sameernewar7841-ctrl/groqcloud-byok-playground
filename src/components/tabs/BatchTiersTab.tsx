"use client";

import React, { useState, useEffect } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { GroqBatchJob } from "@/types/groq";
import { ShinyText } from "@/components/reactbits/ShinyText";
import { SpotlightCard } from "@/components/reactbits/SpotlightCard";
import {
  Layers,
  Zap,
  Download,
  Play,
  Check,
  AlertCircle,
  Loader2,
  FileText,
  DollarSign,
  TrendingUp,
  Cpu,
  Sliders,
  Copy,
  RefreshCw,
  XCircle,
  UploadCloud,
  Split,
  Sparkles,
  ArrowRight,
  GitCompare,
} from "lucide-react";

export function BatchTiersTab() {
  const { apiKey, setIsKeyModalOpen, activeModel } = useApiKey();
  const { hyperparameters, updateHyperparameter } = useWorkspace();

  // Sub-navigation: "Batch Jobs & JSONL Builder", "Service Tiers & Flex Backoff", "LoRA Inference Console"
  const [activeSubTab, setActiveSubTab] = useState<"batch" | "flex" | "lora">("batch");

  // =================== BATCH API STATE ===================
  const defaultChatJsonl = `{"custom_id": "request-001", "method": "POST", "url": "/v1/chat/completions", "body": {"model": "llama-3.3-70b-versatile", "messages": [{"role": "system", "content": "You are a concise translator."}, {"role": "user", "content": "Translate 'Deterministic Tensor Inference' into Spanish."}], "max_tokens": 64}}
{"custom_id": "request-002", "method": "POST", "url": "/v1/chat/completions", "body": {"model": "llama-3.3-70b-versatile", "messages": [{"role": "system", "content": "You are a math tutor."}, {"role": "user", "content": "Compute 14 * 14."}], "max_tokens": 64}}
{"custom_id": "request-003", "method": "POST", "url": "/v1/chat/completions", "body": {"model": "llama-3.1-8b-instant", "messages": [{"role": "user", "content": "List 3 benefits of LPUs."}], "max_tokens": 128}}`;

  const [batchEndpoint, setBatchEndpoint] = useState<"/v1/chat/completions" | "/v1/audio/transcriptions" | "/v1/audio/translations">("/v1/chat/completions");
  const [jsonlContent, setJsonlContent] = useState<string>(defaultChatJsonl);
  const [batchJobs, setBatchJobs] = useState<GroqBatchJob[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // =================== LORA COMPARISON STATE ===================
  const [loraAdapterId, setLoraAdapterId] = useState<string>("lora:custom-finetune-llama3-medical");
  const [loraPrompt, setLoraPrompt] = useState<string>("Describe the recommended clinical protocol for acute post-operative hypotension.");
  const [isLoraComparing, setIsLoraComparing] = useState<boolean>(false);
  const [baseModelResult, setBaseModelResult] = useState<{ text: string; latencyMs: number } | null>(null);
  const [loraModelResult, setLoraModelResult] = useState<{ text: string; latencyMs: number } | null>(null);

  // Load and poll batch jobs
  const fetchBatchJobs = async () => {
    if (!apiKey) return;
    setIsPolling(true);
    try {
      const res = await fetch("/api/groq/batches", {
        headers: { "x-groq-api-key": apiKey },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.data && Array.isArray(data.data)) {
          setBatchJobs(data.data);
        }
      }
    } catch {
      // Ignore poll fail
    } finally {
      setIsPolling(false);
    }
  };

  useEffect(() => {
    if (apiKey) {
      fetchBatchJobs();
    }
  }, [apiKey]);

  const handleCreateBatch = async () => {
    if (!jsonlContent.trim() || isUploading) return;
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    setIsUploading(true);
    setBatchNotice(null);

    try {
      // Step 1: Upload JSONL file to /api/groq/files
      const blob = new Blob([jsonlContent], { type: "application/jsonl" });
      const file = new File([blob], `batch_input_${Date.now()}.jsonl`, { type: "application/jsonl" });

      const fileFormData = new FormData();
      fileFormData.append("file", file);
      fileFormData.append("purpose", "batch");

      const fileRes = await fetch("/api/groq/files", {
        method: "POST",
        headers: { "x-groq-api-key": apiKey },
        body: fileFormData,
      });

      const fileData = await fileRes.json();
      if (!fileRes.ok) {
        throw new Error(fileData.error || "Failed to upload batch manifest file");
      }

      const fileId = fileData.id;

      // Step 2: Create batch job at /api/groq/batches
      const batchRes = await fetch("/api/groq/batches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          input_file_id: fileId,
          endpoint: batchEndpoint,
          completion_window: "24h",
          metadata: { created_via: "groqcloud_byok_playground" },
        }),
      });

      const batchData = await batchRes.json();
      if (!batchRes.ok) {
        throw new Error(batchData.error || "Failed to initiate batch job");
      }

      setBatchNotice(`Batch job ${batchData.id} successfully queued with 50% discount!`);
      fetchBatchJobs();
    } catch (err: unknown) {
      setBatchNotice(`Batch error: ${err instanceof Error ? err.message : "Failed to queue batch"}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleCancelBatch = async (batchId: string) => {
    if (!apiKey) return;
    try {
      await fetch(`/api/groq/batches/${batchId}/cancel`, {
        method: "POST",
        headers: { "x-groq-api-key": apiKey },
      });
      fetchBatchJobs();
    } catch {}
  };

  // Run Side-by-Side LoRA Comparison
  const handleRunLoraCompare = async () => {
    if (!loraPrompt.trim() || isLoraComparing) return;
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    setIsLoraComparing(true);
    setBaseModelResult(null);
    setLoraModelResult(null);

    const baseModelId = "llama-3.3-70b-versatile";

    try {
      // 1. Run Base Model
      const startBase = Date.now();
      const resBase = await fetch("/api/groq/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: baseModelId,
          messages: [{ role: "user", content: loraPrompt.trim() }],
          stream: false,
          max_tokens: 512,
        }),
      });
      const dataBase = await resBase.json();
      setBaseModelResult({
        text: dataBase.choices?.[0]?.message?.content || "No response received",
        latencyMs: Date.now() - startBase,
      });

      // 2. Run LoRA Adapter Model
      const startLora = Date.now();
      const resLora = await fetch("/api/groq/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: loraAdapterId.trim(),
          messages: [{ role: "user", content: loraPrompt.trim() }],
          stream: false,
          max_tokens: 512,
        }),
      });
      const dataLora = await resLora.json();
      setLoraModelResult({
        text: dataLora.choices?.[0]?.message?.content || dataLora.error || "Adapter execution completed",
        latencyMs: Date.now() - startLora,
      });
    } catch {
      // Handled
    } finally {
      setIsLoraComparing(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full bg-transparent overflow-hidden select-none">
      {/* Sub-Header */}
      <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-zinc-50/70 dark:bg-zinc-900/40 backdrop-blur-md">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-zinc-200/70 dark:bg-zinc-900 p-0.5 rounded-lg border border-zinc-300 dark:border-zinc-800 shrink-0">
          <button
            onClick={() => setActiveSubTab("batch")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              activeSubTab === "batch"
                ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs font-semibold"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Async Batch API</span>
          </button>

          <button
            onClick={() => setActiveSubTab("flex")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              activeSubTab === "flex"
                ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs font-semibold"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Flex Tier & Jitter Backoff</span>
          </button>

          <button
            onClick={() => setActiveSubTab("lora")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              activeSubTab === "lora"
                ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs font-semibold"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 text-[#F55036]" />
            <span>LoRA Adapter Console</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-zinc-400 whitespace-nowrap shrink-0">
          <ShinyText text="50% Batch Discount Active" speed={3.5} />
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {/* ========================================================================= */}
        {/* 1. ASYNC BATCH API & JSONL BUILDER */}
        {/* ========================================================================= */}
        {activeSubTab === "batch" && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#F55036]" />
                    <span>JSONL Async Batch Manifest Generator</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Process offline volume within 24 hours at a 50% discount off standard on-demand token prices.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={batchEndpoint}
                    onChange={(e) => setBatchEndpoint(e.target.value as any)}
                    className="text-[11px] font-mono px-2 py-1 bg-zinc-100 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-800 dark:text-zinc-200"
                  >
                    <option value="/v1/chat/completions">/v1/chat/completions</option>
                    <option value="/v1/audio/transcriptions">/v1/audio/transcriptions</option>
                    <option value="/v1/audio/translations">/v1/audio/translations</option>
                  </select>
                </div>
              </div>

              {/* JSONL Editor */}
              <textarea
                value={jsonlContent}
                onChange={(e) => setJsonlContent(e.target.value)}
                rows={6}
                className="w-full p-2.5 text-xs font-mono bg-zinc-950 text-zinc-200 border border-zinc-800 rounded-lg focus:outline-hidden focus:border-[#F55036] leading-relaxed select-text"
              />

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-mono text-zinc-500">
                  {jsonlContent.split("\n").filter((l) => l.trim()).length} request(s) staged
                </span>

                <button
                  onClick={handleCreateBatch}
                  disabled={isUploading || !jsonlContent.trim()}
                  className="px-4 py-1.5 bg-[#F55036] hover:bg-[#E04027] text-white disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-medium flex items-center gap-2 shadow-xs transition-colors"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading to Groq Files & Queuing Batch...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Submit Batch Job (50% Off)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {batchNotice && (
              <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-800 dark:text-zinc-200">
                {batchNotice}
              </div>
            )}

            {/* Live Batch Jobs Table */}
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#F55036]" />
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Groq Batch Jobs Queue
                  </span>
                </div>

                <button
                  onClick={fetchBatchJobs}
                  disabled={isPolling}
                  className="px-2.5 py-1 text-xs font-mono rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${isPolling ? "animate-spin" : ""}`} />
                  <span>Refresh Status</span>
                </button>
              </div>

              {batchJobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500 font-mono">
                  No active or past batch jobs found on this API key. Submit a manifest above to create one.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-400 uppercase">
                        <th className="py-2 px-2">Batch ID</th>
                        <th className="py-2 px-2">Status</th>
                        <th className="py-2 px-2">Requests</th>
                        <th className="py-2 px-2">Created</th>
                        <th className="py-2 px-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchJobs.map((b) => (
                        <tr key={b.id} className="border-b border-zinc-100 dark:border-zinc-800/60 hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                          <td className="py-2.5 px-2 font-semibold text-zinc-900 dark:text-zinc-100">
                            {b.id}
                          </td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                                b.status === "completed"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : b.status === "in_progress"
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 animate-pulse"
                                  : b.status === "failed"
                                  ? "bg-red-500/10 text-red-600 border border-red-500/20"
                                  : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500"
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-zinc-600 dark:text-zinc-400">
                            {b.request_counts?.completed ?? 0} / {b.request_counts?.total ?? 0}
                          </td>
                          <td className="py-2.5 px-2 text-zinc-500 text-[11px]">
                            {b.created_at ? new Date(b.created_at * 1000).toLocaleTimeString() : "--"}
                          </td>
                          <td className="py-2.5 px-2 text-right space-x-2">
                            {b.output_file_id && (
                              <a
                                href={`/api/groq/files/${b.output_file_id}/content`}
                                className="text-[11px] text-[#F55036] hover:underline inline-flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>Results</span>
                              </a>
                            )}
                            {b.status === "in_progress" && (
                              <button
                                onClick={() => handleCancelBatch(b.id)}
                                className="text-[11px] text-red-500 hover:underline"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. FLEX TIER & HTTP 498 JITTER BACKOFF MODELER */}
        {/* ========================================================================= */}
        {activeSubTab === "flex" && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#F55036]" />
                    <span>Groq Flex Processing & HTTP 498 Exponential Backoff</span>
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Flex tier cuts inference costs while using automated jittered retry loops when LPUs hit instantaneous capacity limits.
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg border border-zinc-200 dark:border-zinc-700">
                  <button
                    onClick={() => updateHyperparameter("serviceTier", "on_demand")}
                    className={`px-3 py-1 text-xs font-mono rounded ${
                      hyperparameters.serviceTier === "on_demand"
                        ? "bg-white dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    On-Demand (Guaranteed)
                  </button>
                  <button
                    onClick={() => updateHyperparameter("serviceTier", "flex")}
                    className={`px-3 py-1 text-xs font-mono rounded flex items-center gap-1 ${
                      hyperparameters.serviceTier === "flex"
                        ? "bg-white dark:bg-zinc-900 font-bold text-[#F55036] shadow-xs"
                        : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    <span>Flex Tier (Discounted)</span>
                    <span className="text-[9px] px-1 rounded bg-[#F55036]/10 text-[#F55036] font-sans">Active</span>
                  </button>
                </div>
              </div>

              {/* Technical Jitter Architecture Card */}
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <span className="text-xs font-mono font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#F55036]" />
                  <span>How HTTP 498 Capacity Backoff Works on Groq:</span>
                </span>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-sans">
                  When Flex requests encounter peak cluster utilization, Groq responds with <code className="font-mono text-zinc-800 dark:text-zinc-200">HTTP 498 capacity_exceeded</code>. Our Vercel backend route handler catches this status and automatically re-queues the request with exponential backoff and randomized jitter:
                </p>
                <div className="p-3 bg-zinc-900 text-zinc-200 font-mono text-[11px] rounded-lg">
                  delay = Math.pow(2, attempt) * 500ms + (Math.random() * 250ms)
                </div>
                <div className="flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-mono pt-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Integrated in POST /api/groq/chat and /api/groq/responses with up to 3 automated retries.</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. LORA ADAPTER INFERENCE CONSOLE */}
        {/* ========================================================================= */}
        {activeSubTab === "lora" && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 shadow-xs">
              <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <GitCompare className="w-4 h-4 text-[#F55036]" />
                  <span>LoRA Adapter Inference & Side-by-Side Comparison</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Test and benchmark low-rank adaptation weights deployed on Groq LPUs alongside base Meta Llama 3 models.
                </p>
              </div>

              {/* LoRA ID Input */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Base Foundation Model
                  </label>
                  <input
                    type="text"
                    disabled
                    value="llama-3.3-70b-versatile"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Uploaded LoRA Adapter ID
                  </label>
                  <input
                    type="text"
                    value={loraAdapterId}
                    onChange={(e) => setLoraAdapterId(e.target.value)}
                    placeholder="lora:my-custom-adapter-id or huggingface/repo"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#F55036]"
                  />
                </div>
              </div>

              {/* Test Prompt */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Evaluation Prompt
                </label>
                <textarea
                  value={loraPrompt}
                  onChange={(e) => setLoraPrompt(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 text-xs font-sans bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden focus:border-[#F55036]"
                />
              </div>

              <button
                onClick={handleRunLoraCompare}
                disabled={isLoraComparing || !loraPrompt.trim()}
                className="w-full py-2 px-4 bg-[#F55036] hover:bg-[#E04027] text-white disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-medium flex items-center justify-center gap-2 shadow-xs transition-all"
              >
                {isLoraComparing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Benchmarking Base vs LoRA Adapter in Parallel...</span>
                  </>
                ) : (
                  <>
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>Run Side-by-Side Comparison</span>
                  </>
                )}
              </button>
            </div>

            {/* Comparison Side-by-Side Cards */}
            {(baseModelResult || loraModelResult) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Base Foundation Result */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100">
                      Base Model (Llama 3.3 70B)
                    </span>
                    {baseModelResult?.latencyMs && (
                      <span className="text-[11px] font-mono text-[#F55036]">
                        {baseModelResult.latencyMs}ms
                      </span>
                    )}
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-lg text-xs font-sans text-zinc-800 dark:text-zinc-200 leading-relaxed max-h-72 overflow-y-auto whitespace-pre-wrap">
                    {baseModelResult?.text || "Evaluating..."}
                  </div>
                </div>

                {/* LoRA Adapter Result */}
                <div className="rounded-xl border border-[#F55036]/30 bg-white dark:bg-zinc-900 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                    <span className="text-xs font-mono font-bold text-[#F55036]">
                      LoRA: {loraAdapterId}
                    </span>
                    {loraModelResult?.latencyMs && (
                      <span className="text-[11px] font-mono text-[#F55036]">
                        {loraModelResult.latencyMs}ms
                      </span>
                    )}
                  </div>
                  <div className="p-3 bg-[#F55036]/5 dark:bg-[#F55036]/5 rounded-lg text-xs font-sans text-zinc-800 dark:text-zinc-200 leading-relaxed max-h-72 overflow-y-auto whitespace-pre-wrap border border-[#F55036]/15">
                    {loraModelResult?.text || "Evaluating..."}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
