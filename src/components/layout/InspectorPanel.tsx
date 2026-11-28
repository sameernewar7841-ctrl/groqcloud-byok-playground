"use client";

import React, { useState, useEffect } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { isReasoningModel, isChatModel } from "@/lib/default-models";
import {
  RotateCcw,
  ChevronDown,
  Plus,
  PanelRightClose,
  Globe,
  Terminal,
  Code2,
  FileCode,
  CheckCircle2,
  AlertCircle,
  Zap,
} from "lucide-react";

function Switch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
        checked ? "bg-[#F55036]" : "bg-zinc-300 dark:bg-zinc-700"
      } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function InspectorPanel() {
  const { models, activeModel, setActiveModel } = useApiKey();
  const {
    isInspectorOpen,
    setIsInspectorOpen,
    hyperparameters,
    updateHyperparameter,
    setHyperparameters,
    setActiveTab,
  } = useWorkspace();

  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [stopInput, setStopInput] = useState("");

  if (!isInspectorOpen) return null;

  const currentModelMeta = models.find((m) => m.id === activeModel);
  const maxAllowedTokens = currentModelMeta?.max_output_tokens || 8192;
  const showReasoningSection = isReasoningModel(activeModel);

  // Auto-clamp max tokens when switching to models with smaller output limits
  useEffect(() => {
    if (hyperparameters.maxTokens > maxAllowedTokens) {
      updateHyperparameter("maxTokens", maxAllowedTokens);
    }
  }, [activeModel, maxAllowedTokens, hyperparameters.maxTokens, updateHyperparameter]);

  const resetDefaults = () => {
    setHyperparameters({
      apiMode: "chat",
      serviceTier: "on_demand",
      temperature: 0.7,
      maxTokens: 4096,
      topP: 1.0,
      stream: true,
      stopSequences: [],
      assistantPrefillEnabled: false,
      assistantPrefill: "",
      reasoningEffort: "medium",
      reasoningFormat: "parsed",
      structuredOutputMode: "off",
      jsonSchemaConfig: hyperparameters.jsonSchemaConfig,
      responseFormat: "text",
      browserSearchEnabled: false,
      codeInterpreterEnabled: false,
      prescreenWithGuardrail: false,
    });
  };

  const handleAddStopSequence = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = stopInput.trim().replace(/,/g, "");
      if (val && !hyperparameters.stopSequences.includes(val)) {
        updateHyperparameter("stopSequences", [...hyperparameters.stopSequences, val]);
        setStopInput("");
      }
    }
  };

  const handleRemoveStopSequence = (seq: string) => {
    updateHyperparameter(
      "stopSequences",
      hyperparameters.stopSequences.filter((s) => s !== seq)
    );
  };

  return (
    <aside className="w-76 border-l border-zinc-200 dark:border-zinc-800/80 bg-white/80 dark:bg-[#0E0F12]/80 backdrop-blur-md flex flex-col shrink-0 select-none transition-colors">
      {/* Parameters Header */}
      <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Parameters
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={resetDefaults}
            title="Reset parameters"
            className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsInspectorOpen(false)}
            title="Collapse parameters"
            className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded transition-colors"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-6 flex-1 overflow-y-auto">
        {/* Core Toggles: Stream & JSON Mode */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200 block">Stream</span>
              <span className="text-[10px] text-zinc-500">Stream tokens in real-time</span>
            </div>
            <Switch
              checked={hyperparameters.stream}
              onChange={(val) => updateHyperparameter("stream", val)}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200 block">JSON Mode</span>
              <span className="text-[10px] text-zinc-500">Enforce valid JSON output</span>
            </div>
            <Switch
              checked={hyperparameters.structuredOutputMode === "json_mode"}
              onChange={(val) =>
                updateHyperparameter("structuredOutputMode", val ? "json_mode" : "off")
              }
            />
          </div>
        </div>

        {/* Section: Built-in tools */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-3.5">
          <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block">
            Built-in tools
          </span>

          {/* Browser Search Switch */}
          <div className="flex items-center justify-between">
            <div className="pr-2">
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#F55036]" />
                <span>Browser Search</span>
              </span>
              <span className="text-[10px] text-zinc-500 block mt-0.5">
                Exa-powered live web search for GPT-OSS
              </span>
            </div>
            <Switch
              checked={hyperparameters.browserSearchEnabled}
              onChange={(val) => updateHyperparameter("browserSearchEnabled", val)}
            />
          </div>

          {/* Code Interpreter Switch */}
          <div className="flex items-center justify-between">
            <div className="pr-2">
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-200 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-500" />
                <span>Code Interpreter</span>
              </span>
              <span className="text-[10px] text-zinc-500 block mt-0.5">
                Sandboxed Python 3 execution
              </span>
            </div>
            <Switch
              checked={hyperparameters.codeInterpreterEnabled}
              onChange={(val) => updateHyperparameter("codeInterpreterEnabled", val)}
            />
          </div>
        </div>

        {/* Section: Custom function tools */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2">
          <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block">
            Custom function tools
          </span>
          <button
            type="button"
            onClick={() => setActiveTab("agents-tools")}
            className="w-full py-2 px-3 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700/80 hover:border-[#F55036] dark:hover:border-[#F55036] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Add Function</span>
          </button>
        </div>

        {/* Section: MCP Servers */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2">
          <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block">
            MCP Servers
          </span>
          <button
            type="button"
            onClick={() => setActiveTab("agents-tools")}
            className="w-full py-2 px-3 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700/80 hover:border-[#F55036] dark:hover:border-[#F55036] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Add MCP Server</span>
          </button>
        </div>

        {/* Section: Advanced (Collapsible Accordion) */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 py-1"
          >
            <span>Advanced</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isAdvancedOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {isAdvancedOpen && (
            <div className="pt-4 space-y-4">
              {/* Temperature */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-zinc-400">Temperature</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-medium">
                    {hyperparameters.temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="2.0"
                  step="0.05"
                  value={hyperparameters.temperature}
                  onChange={(e) => updateHyperparameter("temperature", parseFloat(e.target.value))}
                  className="w-full accent-[#F55036] h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Max Tokens */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-zinc-400">Max Tokens</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-medium">
                    {hyperparameters.maxTokens}
                  </span>
                </div>
                <input
                  type="range"
                  min="64"
                  max={Math.max(512, Math.min(maxAllowedTokens, 32768))}
                  step="64"
                  value={Math.min(hyperparameters.maxTokens, maxAllowedTokens)}
                  onChange={(e) => updateHyperparameter("maxTokens", parseInt(e.target.value, 10))}
                  className="w-full accent-[#F55036] h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Top P */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-zinc-400">Top P</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-medium">
                    {hyperparameters.topP.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.05"
                  max="1.0"
                  step="0.05"
                  value={hyperparameters.topP}
                  onChange={(e) => updateHyperparameter("topP", parseFloat(e.target.value))}
                  className="w-full accent-[#F55036] h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Reasoning Effort (if model supports reasoning) */}
              {showReasoningSection && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">Reasoning Effort</span>
                    <span className="font-mono text-zinc-900 dark:text-zinc-100 uppercase text-[10px]">
                      {hyperparameters.reasoningEffort}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded border border-zinc-200 dark:border-zinc-800">
                    {(["none", "low", "medium", "high"] as const).map((effort) => (
                      <button
                        key={effort}
                        type="button"
                        onClick={() => updateHyperparameter("reasoningEffort", effort)}
                        className={`py-1 text-[10px] font-mono rounded capitalize transition-colors ${
                          hyperparameters.reasoningEffort === effort
                            ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold shadow-xs"
                            : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        {effort}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Stop Sequences */}
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-600 dark:text-zinc-400">Stop Sequences</label>
                <div className="p-1.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-md min-h-[32px] flex flex-wrap gap-1 items-center">
                  {hyperparameters.stopSequences.map((seq) => (
                    <span
                      key={seq}
                      className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-[10px] font-mono flex items-center gap-1 text-zinc-800 dark:text-zinc-200"
                    >
                      <span>{seq}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStopSequence(seq)}
                        className="hover:text-red-500"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    placeholder="Type & press Enter"
                    value={stopInput}
                    onChange={(e) => setStopInput(e.target.value)}
                    onKeyDown={handleAddStopSequence}
                    className="flex-1 min-w-[70px] bg-transparent text-xs font-mono focus:outline-hidden text-zinc-800 dark:text-zinc-200 placeholder-zinc-400"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
