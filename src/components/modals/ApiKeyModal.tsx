"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";

function ApiKeyModalDialog() {
  const {
    apiKey,
    storageType,
    isConnected,
    isValidating,
    validationError,
    clearValidationError,
    closeKeyModal,
    validateAndConnect,
    disconnect,
  } = useApiKey();

  const [candidate, setCandidate] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [rememberInBrowser, setRememberInBrowser] = useState(
    () => storageType === "localStorage"
  );

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isValidating) {
        e.preventDefault();
        closeKeyModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isValidating, closeKeyModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await validateAndConnect(candidate, rememberInBrowser);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isValidating) {
          closeKeyModal();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-key-dialog-title"
        className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="api-key-dialog-title"
              className="text-base font-semibold text-[var(--text-ink)]"
            >
              {isConnected ? "Manage Groq API key" : "Connect Groq API key"}
            </h2>
            <p className="mt-1 text-[14px] text-[var(--text-muted)]">
              Requests are validated against Groq&apos;s model list before connecting.
            </p>
          </div>
          <button
            type="button"
            onClick={closeKeyModal}
            disabled={isValidating}
            aria-label="Close API key dialog"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isConnected && apiKey && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-[var(--text-ink)]">
                  {apiKey.slice(0, 6)}••••{apiKey.slice(-4)}
                </p>
                <p className="text-xs text-[var(--text-subtle)]">
                  {storageType === "localStorage"
                    ? "Saved in browser localStorage"
                    : "Stored in memory (this tab only)"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                disconnect();
                setCandidate("");
              }}
              className="shrink-0 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-500/10"
            >
              Disconnect
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="groq-key-input"
              className="block text-[14px] font-medium text-[var(--text-ink)]"
            >
              {isConnected ? "Replace key" : "Groq API key"}
            </label>
            <div className="relative mt-1.5">
              <input
                ref={inputRef}
                id="groq-key-input"
                type={showKey ? "text" : "password"}
                value={candidate}
                onChange={(e) => {
                  setCandidate(e.target.value);
                  if (validationError) clearValidationError();
                }}
                placeholder="gsk_..."
                autoComplete="off"
                spellCheck={false}
                className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-3 pr-10 font-mono text-[14px] text-[var(--text-ink)] placeholder:text-[var(--text-subtle)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-ink)]"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-[14px] text-[var(--text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberInBrowser}
              onChange={(e) => setRememberInBrowser(e.target.checked)}
              className="mt-1 h-4 w-4 rounded accent-[var(--accent-primary)]"
            />
            <span>
              Remember validated key in this browser (<code>localStorage</code>). Leave unchecked for session-only memory storage.
            </span>
          </label>

          {validationError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-700 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {validationError}
                {isConnected
                  ? " Your existing active key was kept unchanged."
                  : ""}
              </span>
            </div>
          )}

          <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-muted)]">
            Browser requests send your key in the <code>x-groq-api-key</code> header to this app&apos;s Next.js API routes (<code>/api/groq/*</code>), which forward it directly to <code>api.groq.com</code> without logging or persisting secrets on the server.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeKeyModal}
              disabled={isValidating}
              className="h-9 rounded-lg border border-[var(--border-hairline)] px-3.5 text-[14px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isValidating || !candidate.trim()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {isValidating && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {isValidating
                  ? "Validating…"
                  : isConnected
                  ? "Validate & replace"
                  : "Validate & connect"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ApiKeyModal() {
  const { isKeyModalOpen } = useApiKey();
  if (!isKeyModalOpen) return null;
  return <ApiKeyModalDialog />;
}
