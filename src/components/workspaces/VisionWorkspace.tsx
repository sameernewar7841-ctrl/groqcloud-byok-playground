"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Code2,
  ImagePlus,
  Loader2,
  Square,
  Trash2,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  ParsedGroqError,
  consumeGroqSseStream,
  parseErrorResponse,
} from "@/lib/groq-client";
import {
  isVisionModel,
  pickPreferredVisionModel,
} from "@/lib/models";
import { RunTelemetry } from "@/types/groq";

interface VisionTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  image?: string;
  telemetry?: RunTelemetry;
  stopped?: boolean;
}

export function VisionWorkspace() {
  const { apiKey, isConnected, models, openKeyModal } = useApiKey();
  const { openCodeModal } = useWorkspace();

  const visionModels = useMemo(
    () => models.filter((m) => isVisionModel(m.id)),
    [models]
  );
  const defaultVision = useMemo(
    () => pickPreferredVisionModel(models),
    [models]
  );

  const [visionModel, setVisionModel] = useState(defaultVision);
  const [imageSource, setImageSource] = useState<"file" | "url">("file");
  const [imageData, setImageData] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [prompt, setPrompt] = useState(
    "Describe what is visible in this image and extract any key text cleanly."
  );
  const [jsonMode, setJsonMode] = useState(false);
  const [turns, setTurns] = useState<VisionTurn[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<ParsedGroqError | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeImage =
    imageSource === "file" ? imageData : imageUrlInput.trim();
  const activeModel = visionModels.some((m) => m.id === visionModel)
    ? visionModel
    : defaultVision;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError({
        status: 400,
        code: "bad_request",
        message: "Base64 image upload must be 4 MB or smaller.",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageData(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const buildRequestMessages = (
    history: VisionTurn[],
    pendingText: string,
    pendingImage?: string
  ) => {
    const formatted: Record<string, unknown>[] = history.map((t) => {
      if (t.role === "user" && t.image) {
        return {
          role: "user",
          content: [
            ...(t.text ? [{ type: "text", text: t.text }] : []),
            { type: "image_url", image_url: { url: t.image } },
          ],
        };
      }
      return { role: t.role, content: t.text };
    });

    if (pendingText.trim() || pendingImage) {
      formatted.push({
        role: "user",
        content: [
          ...(pendingText.trim() ? [{ type: "text", text: pendingText.trim() }] : []),
          ...(pendingImage
            ? [{ type: "image_url", image_url: { url: pendingImage } }]
            : []),
        ],
      });
    }
    return formatted;
  };

  const handleViewCode = () => {
    const sampleImage =
      imageSource === "url" && imageUrlInput.trim()
        ? imageUrlInput.trim()
        : imageData
        ? "<data-url-or-image-url>"
        : "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Cat03.jpg/481px-Cat03.jpg";
    openCodeModal({
      title: "Vision Completion",
      endpointPath: "/openai/v1/chat/completions",
      upstreamUrl: "https://api.groq.com/openai/v1/chat/completions",
      method: "POST",
      model: activeModel,
      bodyType: "json",
      payload: {
        model: activeModel,
        messages: buildRequestMessages(turns, prompt, sampleImage),
        temperature: 0.4,
        max_completion_tokens: 2048,
        stream: true,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      },
      pythonMethod: "chat",
    });
  };

  const handleRun = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!apiKey) {
      openKeyModal();
      return;
    }
    const cleanPrompt = prompt.trim();
    const imgToSend = turns.length === 0 ? activeImage : activeImage || undefined;
    if (!cleanPrompt && !imgToSend) {
      setError({
        status: 400,
        code: "bad_request",
        message: "Provide an image (upload or URL) and question.",
      });
      return;
    }

    setError(null);
    const userTurn: VisionTurn = {
      id: `v_u_${Date.now()}`,
      role: "user",
      text: cleanPrompt,
      image: imgToSend || undefined,
    };
    const assistantId = `v_a_${Date.now() + 1}`;
    const payloadMessages = buildRequestMessages(turns, cleanPrompt, imgToSend);

    setTurns((prev) => [
      ...prev,
      userTurn,
      { id: assistantId, role: "assistant", text: "" },
    ]);
    setIsRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const startTime = performance.now();

    try {
      const res = await fetch("/api/groq/vision", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: activeModel,
          messages: payloadMessages,
          stream: true,
          temperature: 0.4,
          max_tokens: 2048,
          json_mode: jsonMode,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const parsed = await parseErrorResponse(res);
        setError(parsed);
        setTurns((prev) => prev.filter((t) => t.id !== userTurn.id && t.id !== assistantId));
        return;
      }

      const streamed = await consumeGroqSseStream(res, controller.signal, {
        model: activeModel,
        apiMode: "chat",
        startTime,
        onUpdate: (partial) => {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === assistantId
                ? { ...t, text: partial.content, telemetry: partial.telemetry }
                : t
            )
          );
        },
      });

      setTurns((prev) =>
        prev.map((t) =>
          t.id === assistantId
            ? {
                ...t,
                text: streamed.content,
                telemetry: streamed.telemetry,
                stopped: streamed.stopped,
              }
            : t
        )
      );
      setPrompt("");
    } catch (err) {
      if (controller.signal.aborted) {
        setTurns((prev) =>
          prev.map((t) => (t.id === assistantId ? { ...t, stopped: true } : t))
        );
      } else {
        setError({
          status: 0,
          code: "network_error",
          message: err instanceof Error ? err.message : "Vision request failed.",
        });
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-[var(--text-ink)]">
            Vision
          </span>
          <label htmlFor="vision-model-select" className="sr-only">
            Vision model
          </label>
          <select
            id="vision-model-select"
            value={activeModel}
            onChange={(e) => setVisionModel(e.target.value)}
            className="h-8 max-w-[260px] truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[13px] text-[var(--text-ink)]"
          >
            {(visionModels.length > 0
              ? visionModels
              : [{ id: "meta-llama/llama-4-scout-17b-16e-instruct" }]
            ).map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-[14px] text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={jsonMode}
              onChange={(e) => setJsonMode(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>JSON Mode</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-2.5 text-[14px] text-[var(--text-muted)] hover:text-[var(--text-ink)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleViewCode}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] font-medium text-[var(--text-ink)]"
          >
            <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>View code</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-4 sm:p-6">
        {/* Image Source Input Card */}
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-[var(--text-ink)]">
              Image input
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
              <button
                type="button"
                onClick={() => setImageSource("file")}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                  imageSource === "file"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Upload (&le; 4 MB)
              </button>
              <button
                type="button"
                onClick={() => setImageSource("url")}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                  imageSource === "url"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Image URL
              </button>
            </div>
          </div>

          <div className="mt-3">
            {imageSource === "file" ? (
              <div className="flex flex-wrap items-center gap-4">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-[14px] text-[var(--text-ink)] hover:border-[var(--accent-primary)]"
                >
                  <ImagePlus className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>{imageData ? "Replace image" : "Choose PNG, JPEG, or WebP"}</span>
                </button>
                {imageData && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageData}
                    alt="Selected vision input"
                    className="h-20 rounded-lg border border-[var(--border-hairline)] object-contain"
                  />
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label htmlFor="vision-url-input" className="sr-only">
                  Image URL
                </label>
                <input
                  id="vision-url-input"
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https://example.com/diagram.png"
                  className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-[13px] text-[var(--text-ink)]"
                />
              </div>
            )}
          </div>
        </section>

        {/* Results */}
        {turns.length > 0 && (
          <section className="space-y-4 max-w-[72ch]">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={
                  turn.role === "user"
                    ? "rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3"
                    : "px-1"
                }
              >
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  {turn.role}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[16px] leading-[1.6] text-[var(--text-ink)]">
                  {turn.text || (isRunning && turn.role === "assistant" ? (
                    <span className="inline-flex items-center gap-1.5 text-[14px] text-[var(--text-subtle)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Analyzing image…
                    </span>
                  ) : "")}
                </p>
                {turn.telemetry && (
                  <p className="mt-2 font-mono text-[12px] text-[var(--text-subtle)]">
                    {[
                      turn.telemetry.model,
                      turn.telemetry.completionTokens !== undefined
                        ? `${turn.telemetry.completionTokens} tok`
                        : null,
                      turn.telemetry.ttftMs !== undefined
                        ? `${turn.telemetry.ttftMs} ms TTFT`
                        : null,
                      turn.stopped ? "Stopped" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-[14px] text-red-800 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error.message}</span>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleRun}
          className="mt-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
        >
          <label htmlFor="vision-prompt-input" className="sr-only">
            Question or OCR instruction
          </label>
          <textarea
            id="vision-prompt-input"
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about the image or specify extraction format..."
            className="w-full resize-y bg-transparent text-[16px] leading-[1.6] text-[var(--text-ink)] placeholder:text-[var(--text-subtle)] focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : !isConnected ? (
              <button
                type="button"
                onClick={openKeyModal}
                className="inline-flex h-9 items-center rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white"
              >
                Connect API key
              </button>
            ) : (
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Run Vision
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
