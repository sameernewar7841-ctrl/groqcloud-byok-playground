"use client";

import React, { useState } from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { ApiKeyProvider } from "@/context/ApiKeyContext";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";
import { AmbientEffectsProvider, useAmbientEffects } from "@/context/AmbientEffectsContext";
import { Clouds2Background } from "@/components/effects/Clouds2Background";
import { Noise } from "@/components/reactbits/Noise";
import { TopBar } from "@/components/layout/TopBar";
import { NavigationSidebar } from "@/components/layout/NavigationSidebar";
import { InspectorPanel } from "@/components/layout/InspectorPanel";
import { ApiKeyModal } from "@/components/modals/ApiKeyModal";
import { CodeExportModal } from "@/components/modals/CodeExportModal";
import { ChatReasoningTab } from "@/components/tabs/ChatReasoningTab";
import { VisionAudioTab } from "@/components/tabs/VisionAudioTab";
import { AgentsToolsTab } from "@/components/tabs/AgentsToolsTab";
import { SafetyGuardrailsTab } from "@/components/tabs/SafetyGuardrailsTab";
import { BatchTiersTab } from "@/components/tabs/BatchTiersTab";

function WorkspaceShell() {
  const { activeTab, setSystemPrompt } = useWorkspace();
  const { cloudsEnabled, cloudsTheme, cloudsSpeed, cloudsOpacity, noiseEnabled } = useAmbientEffects();
  const [injectedPrompt, setInjectedPrompt] = useState<string | undefined>(undefined);

  const handleSelectPreset = (prompt: string, model?: string, sysPrompt?: string) => {
    setInjectedPrompt(prompt);
    if (sysPrompt) {
      setSystemPrompt(sysPrompt);
    }
  };

  const handleNewChat = () => {
    setInjectedPrompt("");
  };

  return (
    <div
      className={`flex flex-col h-screen w-screen overflow-hidden font-sans antialiased relative transition-colors ${
        cloudsEnabled
          ? "bg-white/85 dark:bg-zinc-950/80 backdrop-blur-xs text-zinc-900 dark:text-zinc-100"
          : "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
      }`}
    >
      {/* Vanta.js Clouds2 3D Shader Ambient Background */}
      <Clouds2Background
        config={{
          enabled: cloudsEnabled,
          theme: cloudsTheme,
          speed: cloudsSpeed,
          opacity: cloudsOpacity,
        }}
      />

      {/* React Bits Noise Overlay */}
      {noiseEnabled && <Noise opacity={0.035} />}

      {/* Persistent Developer Workstation Top Bar */}
      <TopBar />

      {/* Main 3-Column Workstation Layout */}
      <div className="flex-1 flex overflow-hidden relative z-10">
        {/* Left Collapsible Navigation & History Sidebar */}
        <NavigationSidebar
          onSelectPrompt={handleSelectPreset}
          onNewChat={handleNewChat}
        />

        {/* Center Interactive Playground Tab */}
        <main
          className={`flex-1 flex flex-col h-full overflow-hidden relative transition-colors ${
            cloudsEnabled
              ? "bg-white/70 dark:bg-zinc-950/70 backdrop-blur-xs"
              : "bg-white dark:bg-zinc-950"
          }`}
        >
          {activeTab === "chat-reasoning" && (
            <ChatReasoningTab
              externalPrompt={injectedPrompt}
              onClearExternalPrompt={() => setInjectedPrompt(undefined)}
            />
          )}

          {activeTab === "vision-audio" && <VisionAudioTab />}

          {activeTab === "agents-tools" && <AgentsToolsTab />}

          {activeTab === "safety-guardrails" && <SafetyGuardrailsTab />}

          {activeTab === "batch-tiers" && <BatchTiersTab />}
        </main>

        {/* Right Collapsible Inspector & Telemetry Panel */}
        <InspectorPanel />
      </div>

      {/* Global Security BYOK Modal */}
      <ApiKeyModal />

      {/* Global cURL & SDK Code Export Modal */}
      <CodeExportModal />
    </div>
  );
}

export default function Home() {
  return (
    <ThemeProvider>
      <ApiKeyProvider>
        <WorkspaceProvider>
          <AmbientEffectsProvider>
            <WorkspaceShell />
          </AmbientEffectsProvider>
        </WorkspaceProvider>
      </ApiKeyProvider>
    </ThemeProvider>
  );
}
