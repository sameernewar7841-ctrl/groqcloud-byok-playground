"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, X } from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  buildNormalizedChatSpec,
  generateCurlCode,
  generateJavaScriptCode,
  generatePythonCode,
} from "@/lib/groq-request";

type CodeLang = "curl" | "python" | "javascript";

export function CodeExportModal() {
  const { isCodeModalOpen, closeCodeModal, codeModalSpec } = useWorkspace();
  const {
    systemPrompt,
    messages,
    composerDraft,
    composerImages,
    hyperparameters,
    customTools,
  } = useWorkspace();
  const { selectedModel, models } = useApiKey();

  const [lang, setLang] = useState<CodeLang>("python");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isCodeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeCodeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCodeModalOpen, closeCodeModal]);

  const chatBuild = useMemo(() => {
    const modelMeta = models.find((m) => m.id === selectedModel);
    const enabledChatTools = customTools.filter((t) => t.enabledInChat);
    return buildNormalizedChatSpec({
      model: selectedModel,
      modelMeta,
      systemPrompt,
      messages,
      draftPrompt: composerDraft,
      draftImages: composerImages,
      hyperparameters,
      customTools: enabledChatTools.length > 0 ? enabledChatTools : undefined,
    });
  }, [
    models,
    selectedModel,
    systemPrompt,
    messages,
    composerDraft,
    composerImages,
    hyperparameters,
    customTools,
  ]);

  const activeSpec = codeModalSpec ?? chatBuild.spec;
  const warnings = codeModalSpec ? [] : chatBuild.capabilityWarnings;
  const schemaError = codeModalSpec ? null : chatBuild.schemaError;

  const snippet = useMemo(() => {
    if (lang === "curl") return generateCurlCode(activeSpec);
    if (lang === "python") return generatePythonCode(activeSpec);
    return generateJavaScriptCode(activeSpec);
  }, [lang, activeSpec]);

  if (!isCodeModalOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeCodeModal();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-export-title"
        className="flex max-h-[88dvh] w-full max-w-3xl flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="code-export-title"
              className="text-base font-semibold text-[var(--text-ink)]"
            >
              View code · {activeSpec.title}
            </h2>
            <p className="truncate font-mono text-xs text-[var(--text-subtle)]">
              {activeSpec.method} {activeSpec.upstreamUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={closeCodeModal}
            aria-label="Close code export dialog"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-2.5">
          <div className="flex items-center gap-1" role="tablist" aria-label="Language">
            {(
              [
                { id: "python", label: "Python" },
                { id: "javascript", label: "JavaScript" },
                { id: "curl", label: "cURL" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={lang === tab.id}
                onClick={() => setLang(tab.id)}
                className={`rounded-md px-3 py-1 text-[14px] font-medium transition-colors ${
                  lang === tab.id
                    ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[var(--text-subtle)]">
              Uses <code>GROQ_API_KEY</code> env var
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[14px] font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {(schemaError || warnings.length > 0) && (
          <div className="space-y-1 border-b border-[var(--border-hairline)] bg-amber-500/10 px-5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {schemaError && (
              <p className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  JSON Schema is invalid ({schemaError}), so{" "}
                  <code>response_format</code> was omitted until fixed.
                </span>
              </p>
            )}
            {warnings.map((w) => (
              <p key={w} className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-auto bg-[#181715] p-5 text-[#f4f1ea]">
          <pre className="font-mono text-[13px] leading-relaxed whitespace-pre">
            <code>{snippet}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
