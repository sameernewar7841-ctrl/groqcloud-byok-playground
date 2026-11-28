"use client";

import React, { useState, useEffect } from "react";
import { useApiKey, StorageType } from "@/context/ApiKeyContext";
import {
  Key,
  Lock,
  ShieldCheck,
  Trash2,
  ExternalLink,
  Check,
  AlertCircle,
  Loader2,
  X,
  Eye,
  EyeOff,
} from "lucide-react";

export function ApiKeyModal() {
  const {
    apiKey,
    storageType,
    isValidated,
    isValidating,
    validationError,
    isKeyModalOpen,
    setIsKeyModalOpen,
    saveApiKey,
    clearApiKey,
    refreshModels,
  } = useApiKey();

  const [inputKey, setInputKey] = useState<string>(apiKey);
  const [selectedStorage, setSelectedStorage] = useState<StorageType>(storageType);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  useEffect(() => {
    setInputKey(apiKey);
    setSelectedStorage(storageType);
  }, [apiKey, storageType, isKeyModalOpen]);

  if (!isKeyModalOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const success = await saveApiKey(inputKey, selectedStorage);
    if (success) {
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    }
  };

  const handleClear = () => {
    clearApiKey();
    setInputKey("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="w-full max-w-lg bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F55036]/10 border border-[#F55036]/20 flex items-center justify-center">
              <Key className="w-4 h-4 text-[#F55036]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Groq API Key (BYOK)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Direct client-side key injection with zero server storage
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsKeyModalOpen(false)}
            className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                API Key
              </label>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-[#F55036] hover:underline flex items-center gap-1"
              >
                <span>Get API key from Groq Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="gsk_..."
                className="w-full pl-3 pr-10 py-2 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden focus:border-[#F55036] focus:ring-1 focus:ring-[#F55036] transition-all"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Storage Mode Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Browser Storage Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex flex-col p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                  selectedStorage === "localStorage"
                    ? "border-[#F55036] bg-[#F55036]/5 dark:bg-[#F55036]/10"
                    : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    localStorage
                  </span>
                  <input
                    type="radio"
                    name="storageType"
                    checked={selectedStorage === "localStorage"}
                    onChange={() => setSelectedStorage("localStorage")}
                    className="accent-[#F55036]"
                  />
                </div>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Persists across reloads & sessions
                </span>
              </label>

              <label
                className={`flex flex-col p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                  selectedStorage === "sessionStorage"
                    ? "border-[#F55036] bg-[#F55036]/5 dark:bg-[#F55036]/10"
                    : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    sessionStorage
                  </span>
                  <input
                    type="radio"
                    name="storageType"
                    checked={selectedStorage === "sessionStorage"}
                    onChange={() => setSelectedStorage("sessionStorage")}
                    className="accent-[#F55036]"
                  />
                </div>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Erased when browser tab closes
                </span>
              </label>
            </div>
          </div>

          {/* Validation Status Notice */}
          {isValidating && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F55036]" />
              <span>Verifying API key against Groq /v1/models endpoint...</span>
            </div>
          )}

          {!isValidating && isValidated === true && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>API Key verified active. Connected to Groq LPU cluster.</span>
            </div>
          )}

          {!isValidating && isValidated === false && validationError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" />
              <div className="space-y-0.5">
                <span className="font-semibold">Verification Alert:</span>
                <p className="font-mono text-[11px] opacity-90">{validationError}</p>
              </div>
            </div>
          )}

          {/* Security Architecture Guarantee Note */}
          <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 space-y-1">
            <div className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-[#F55036]" />
              <span>Security & Privacy Architecture</span>
            </div>
            <p>
              Your key is stored strictly in client-side storage ({selectedStorage}) and forwarded via the <code className="font-mono text-zinc-700 dark:text-zinc-300">x-groq-api-key</code> request header. The server acts as a stateless streaming proxy and never persists or logs your secret.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800">
            {apiKey ? (
              <button
                type="button"
                onClick={handleClear}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Key</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsKeyModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isValidating || !inputKey.trim()}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#F55036] hover:bg-[#E04027] disabled:opacity-50 disabled:pointer-events-none rounded-lg shadow-sm transition-all"
              >
                {isValidating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : saveSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <span>Save & Verify Key</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
