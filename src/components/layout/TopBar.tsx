"use client";

import React, { useState } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useTheme } from "@/context/ThemeContext";
import { useAmbientEffects } from "@/context/AmbientEffectsContext";
import { TabId } from "@/types/groq";
import { DecryptedText } from "@/components/reactbits/DecryptedText";
import { ShinyText } from "@/components/reactbits/ShinyText";
import { Magnet } from "@/components/reactbits/Magnet";
import {
  Key,
  Sun,
  Moon,
  Code2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
  Eye,
  Wrench,
  ShieldCheck,
  Layers,
  AlertTriangle,
  Cloud,
  Sliders,
} from "lucide-react";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "chat-reasoning", label: "Chat & Reasoning", icon: MessageSquare },
  { id: "vision-audio", label: "Vision & Audio", icon: Eye },
  { id: "agents-tools", label: "Agents & MCP Tools", icon: Wrench },
  { id: "safety-guardrails", label: "Safety & Guardrails", icon: ShieldCheck },
  { id: "batch-tiers", label: "Batch & Service Tiers", icon: Layers },
];

export function TopBar() {
  const { apiKey, storageType, isValidated, setIsKeyModalOpen } = useApiKey();
  const {
    activeTab,
    setActiveTab,
    isSidebarOpen,
    setIsSidebarOpen,
    isInspectorOpen,
    setIsInspectorOpen,
    setIsCodeModalOpen,
  } = useWorkspace();
  const { theme, toggleTheme } = useTheme();
  const {
    cloudsEnabled,
    toggleClouds,
    cloudsTheme,
    setCloudsTheme,
    cloudsSpeed,
    setCloudsSpeed,
    cloudsOpacity,
    setCloudsOpacity,
  } = useAmbientEffects();

  const [isCloudsMenuOpen, setIsCloudsMenuOpen] = useState<boolean>(false);

  const maskedKey = apiKey
    ? `${apiKey.slice(0, 7)}...${apiKey.slice(-4)}`
    : "";

  return (
    <header className="h-13 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/85 backdrop-blur-md flex items-center justify-between px-3 md:px-4 select-none shrink-0 transition-colors z-20">
      {/* Left: Brand & Sidebar toggle */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setIsSidebarOpen((prev) => !prev)}
          title="Toggle Navigation Sidebar (Cmd+B)"
          className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded transition-colors"
        >
          {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
        </button>

        <div className="flex items-center gap-2">
          {/* Groq Stylized Logo Mark */}
          <div className="w-6 h-6 rounded bg-[#F55036] flex items-center justify-center shadow-sm">
            <svg
              className="w-3.5 h-3.5 text-white"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.2L18.8 8 12 11.8 5.2 8 12 4.2zM4.8 9.5L11 13v7.4l-6.2-3.4V9.5zm14.4 0v7.5L13 20.4V13l6.2-3.5z" />
            </svg>
          </div>

          <div className="flex items-baseline gap-2 shrink-0 whitespace-nowrap">
            <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap cursor-default">
              <DecryptedText
                text="GroqCloud"
                animateOn="hover"
                speed={35}
                maxIterations={8}
                className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100"
              />
            </span>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-600 dark:text-zinc-300 bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 whitespace-nowrap">
              <ShinyText text="BYOK Playground" speed={3.5} />
            </span>
          </div>
        </div>
      </div>

      {/* Center: Tabs Switcher */}
      <nav className="hidden lg:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-900/80 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800/80 shrink-0">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-all ${
                isActive
                  ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs border border-zinc-200/80 dark:border-zinc-700/60 font-semibold"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/40"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? "text-[#F55036]" : "opacity-70"}`} />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Actions, Vanta Clouds2 Toggle, BYOK Pill, Theme Toggle, Inspector Toggle */}
      <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
        {/* Vanta.js Clouds2 Ambient Background Toggle & Controls */}
        <div className="relative">
          <button
            onClick={() => setIsCloudsMenuOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2 py-1 text-xs font-mono rounded border transition-all ${
              cloudsEnabled
                ? "bg-[#F55036]/15 border-[#F55036]/40 text-[#F55036] font-semibold"
                : "bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
            title="Vanta.js Clouds2 3D Ambient Shader Settings"
          >
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline text-[11px]">Clouds2</span>
            <span className={`w-1.5 h-1.5 rounded-full ${cloudsEnabled ? "bg-[#F55036] animate-pulse" : "bg-zinc-400"}`} />
          </button>

          {/* Quick Popover Menu */}
          {isCloudsMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-60 p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-50 space-y-3 font-sans text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#F55036]" />
                  <span>Vanta Clouds2 3D</span>
                </span>
                <button
                  onClick={() => toggleClouds()}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium ${
                    cloudsEnabled
                      ? "bg-[#F55036] text-white"
                      : "bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                  }`}
                >
                  {cloudsEnabled ? "ON" : "OFF"}
                </button>
              </div>

              {/* Theme Palette */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono uppercase text-zinc-400 block">Atmosphere Palette</span>
                <div className="grid grid-cols-3 gap-1 text-[11px] font-mono">
                  {[
                    { id: "groq", label: "Groq" },
                    { id: "azure", label: "Azure" },
                    { id: "violet", label: "Void" },
                  ].map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setCloudsTheme(p.id as any)}
                      className={`px-1.5 py-1 rounded text-center truncate border transition-all ${
                        cloudsTheme === p.id
                          ? "bg-[#F55036]/10 border-[#F55036] text-[#F55036] font-semibold"
                          : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Speed Control */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-500">Drift Speed</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300">{cloudsSpeed}x</span>
                </div>
                <div className="flex gap-1 font-mono text-[10px]">
                  {[0.5, 1.0, 1.8].map((s) => (
                    <button
                      key={s}
                      onClick={() => setCloudsSpeed(s)}
                      className={`flex-1 py-0.5 rounded border ${
                        cloudsSpeed === s
                          ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-bold border-transparent"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Opacity Control */}
              <div className="space-y-1 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-500">Backdrop Opacity</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300">{Math.round(cloudsOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.0"
                  step="0.05"
                  value={cloudsOpacity}
                  onChange={(e) => setCloudsOpacity(parseFloat(e.target.value))}
                  className="w-full accent-[#F55036] h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>

        {/* Code Export Button */}
        <Magnet padding={15} magnetStrength={0.15}>
          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-800 transition-colors shrink-0 whitespace-nowrap"
            title="View API cURL & Code Snippets"
          >
            <Code2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span className="whitespace-nowrap">cURL / SDK</span>
          </button>
        </Magnet>

        {/* BYOK API Key Status Pill */}
        <Magnet padding={15} magnetStrength={0.15}>
          <button
            onClick={() => setIsKeyModalOpen(true)}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border transition-all shrink-0 whitespace-nowrap ${
              apiKey
                ? isValidated === false
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15"
                : "bg-zinc-100 dark:bg-zinc-900 border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-[#F55036] hover:text-[#F55036]"
            }`}
            title="Configure Groq API Key (BYOK)"
          >
            {apiKey ? (
              <>
                {isValidated === false ? (
                  <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                ) : (
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                )}
                <span className="font-mono text-[11px] whitespace-nowrap">{maskedKey}</span>
                <span className="text-[10px] font-mono uppercase bg-zinc-200 dark:bg-zinc-800/80 px-1 py-0.2 rounded text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                  {storageType === "localStorage" ? "local" : "session"}
                </span>
              </>
            ) : (
              <>
                <Key className="w-3 h-3 text-[#F55036] shrink-0" />
                <span className="font-medium text-[11px] whitespace-nowrap">Set API Key</span>
              </>
            )}
          </button>
        </Magnet>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
          className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded transition-colors"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Inspector Panel Toggle */}
        <button
          onClick={() => setIsInspectorOpen((prev) => !prev)}
          title="Toggle Parameters & Inspector Panel"
          className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded transition-colors"
        >
          {isInspectorOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
