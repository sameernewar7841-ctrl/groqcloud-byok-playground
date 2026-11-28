"use client";

import React, { useState } from "react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useApiKey } from "@/context/ApiKeyContext";
import { PRESET_PROMPTS } from "@/lib/presets";
import { isChatModel, isReasoningModel } from "@/lib/default-models";
import { GroqModel } from "@/types/groq";
import { SpotlightCard } from "@/components/reactbits/SpotlightCard";
import { DecryptedText } from "@/components/reactbits/DecryptedText";
import {
  Bookmark,
  Clock,
  Sparkles,
  ChevronRight,
  Plus,
  Trash2,
  Terminal,
  Cpu,
  Layers,
  Wrench,
  Eye,
  ShieldCheck,
  Search,
  Zap,
} from "lucide-react";

export function NavigationSidebar({
  onSelectPrompt,
  onNewChat,
}: {
  onSelectPrompt?: (prompt: string, model?: string, systemPrompt?: string) => void;
  onNewChat?: () => void;
}) {
  const { isSidebarOpen, activeTab, setActiveTab } = useWorkspace();
  const { models, activeModel, setActiveModel } = useApiKey();
  const [filterQuery, setFilterQuery] = useState("");

  if (!isSidebarOpen) return null;

  // Filter presets for current tab
  const tabPresets = PRESET_PROMPTS.filter((p) => p.tab === activeTab);

  return (
    <aside className="w-68 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/75 dark:bg-zinc-950/75 backdrop-blur-md flex flex-col shrink-0 overflow-y-auto select-none transition-colors">
      {/* Top Action */}
      <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
        <button
          onClick={onNewChat}
          className="w-full flex items-center justify-center gap-2 py-1.5 px-3 text-xs font-medium text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xs transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-[#F55036]" />
          <span>New Session</span>
        </button>
      </div>

      <div className="p-3 space-y-5 flex-1">
        {/* Curated Presets for Current Tab */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            <Sparkles className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Workspace Presets</span>
          </div>

          <div className="space-y-1.5">
            {tabPresets.map((preset) => (
              <SpotlightCard
                key={preset.id}
                spotlightColor="rgba(245, 80, 54, 0.14)"
                className="cursor-pointer border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#F55036]/50 transition-all group"
                onClick={() => {
                  if (onSelectPrompt) {
                    onSelectPrompt(preset.userPrompt, preset.model, preset.systemPrompt);
                  }
                  if (preset.model) {
                    setActiveModel(preset.model);
                  }
                }}
              >
                <div className="p-2">
                  <div className="flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-[#F55036] transition-colors">
                    <span className="truncate">{preset.title}</span>
                    <ChevronRight className="w-3 h-3 text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">
                    {preset.description}
                  </p>
                  <div className="mt-1 flex items-center gap-1">
                    <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                      {preset.model.replace("preview", "prev")}
                    </span>
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>

        {/* Quick Model Navigator */}
        <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              <span>Groq LPU Fleet</span>
            </span>
            <span className="font-mono text-[10px] text-zinc-400">
              {activeTab === "chat-reasoning" ? "Chat Models" : `${models.length} Total`}
            </span>
          </div>

          <div className="space-y-1">
            {(() => {
              // Deduplicate models by canonical ID (e.g. meta-llama/foo vs foo)
              const seen = new Set<string>();
              const uniqueModels: typeof models = [];
              for (const m of models) {
                const canonical = m.id.replace(/^meta-llama\//, "");
                if (!seen.has(canonical)) {
                  seen.add(canonical);
                  uniqueModels.push(m);
                }
              }

              const chatModels = uniqueModels.filter((m) => isChatModel(m.id));
              const audioModels = uniqueModels.filter((m) => m.category === "audio");
              const safetyModels = uniqueModels.filter((m) => m.category === "safety");

              const displayList =
                activeTab === "chat-reasoning" || activeTab === "agents-tools"
                  ? chatModels.slice(0, 8)
                  : activeTab === "vision-audio"
                  ? [...uniqueModels.filter((m) => m.category === "vision" || m.category === "audio"), ...chatModels].slice(0, 8)
                  : activeTab === "safety-guardrails"
                  ? [...safetyModels, ...chatModels].slice(0, 8)
                  : uniqueModels.slice(0, 8);

              return displayList.map((m) => {
                const isSelected = activeModel === m.id;
                const isReasoning = isReasoningModel(m.id);
                return (
                  <button
                    key={m.id}
                    title={m.id}
                    onClick={() => {
                      setActiveModel(m.id);
                      if (m.category === "audio" && activeTab !== "vision-audio") {
                        setActiveTab("vision-audio");
                      } else if (m.category === "safety" && activeTab !== "safety-guardrails") {
                        setActiveTab("safety-guardrails");
                      }
                    }}
                    className={`w-full text-left px-2 py-1 rounded text-xs font-mono flex items-center justify-between gap-1.5 transition-colors ${
                      isSelected
                        ? "bg-zinc-200/80 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 font-semibold border-l-2 border-[#F55036]"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <span className="truncate text-[11px] min-w-0">
                      <DecryptedText
                        text={m.id}
                        animateOn="hover"
                        speed={25}
                        maxIterations={6}
                        characters="abcdef0123456789-_"
                      />
                    </span>
                    <span className="text-[9px] shrink-0 font-sans">
                      {isReasoning ? (
                        <span className="text-purple-600 dark:text-purple-400 font-medium">reasoning</span>
                      ) : m.category === "audio" ? (
                        <span className="text-blue-600 dark:text-blue-400 font-medium">audio</span>
                      ) : m.category === "safety" ? (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">safety</span>
                      ) : m.speed_estimate ? (
                        <span className="text-[#F55036] opacity-90">{m.speed_estimate.split(" ")[0]}</span>
                      ) : (
                        <span className="text-zinc-400">chat</span>
                      )}
                    </span>
                  </button>
                );
              });
            })()}
          </div>
        </div>

        {/* Documentation & Resources Note */}
        <SpotlightCard
          spotlightColor="rgba(245, 80, 54, 0.16)"
          className="p-2.5 bg-zinc-100 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800/60 text-[11px] text-zinc-500 space-y-1"
        >
          <span className="font-medium text-zinc-700 dark:text-zinc-300 block">
            Groq LPU Highlights
          </span>
          <p className="text-[10px] leading-relaxed">
            Deterministic tensor processing units deliver sub-100ms TTFT and over 1,200 tok/s on Meta Llama 3.1 8B Instant.
          </p>
        </SpotlightCard>
      </div>
    </aside>
  );
}
