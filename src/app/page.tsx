"use client";

import React from "react";
import { Header } from "@/components/layout/Header";
import { ParametersPanel } from "@/components/layout/ParametersPanel";
import { ApiKeyModal } from "@/components/modals/ApiKeyModal";
import { CodeExportModal } from "@/components/modals/CodeExportModal";
import { AgentsWorkspace } from "@/components/workspaces/AgentsWorkspace";
import { BatchWorkspace } from "@/components/workspaces/BatchWorkspace";
import { ChatWorkspace } from "@/components/workspaces/ChatWorkspace";
import { SafetyWorkspace } from "@/components/workspaces/SafetyWorkspace";
import { SpeechWorkspace } from "@/components/workspaces/SpeechWorkspace";
import { TranscriptionWorkspace } from "@/components/workspaces/TranscriptionWorkspace";
import { VisionWorkspace } from "@/components/workspaces/VisionWorkspace";
import { ApiKeyProvider } from "@/context/ApiKeyContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";

function WorkspaceShell() {
  const { activeWorkspace } = useWorkspace();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-ink)]">
      <Header />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeWorkspace === "chat" && <ChatWorkspace />}
          {activeWorkspace === "vision" && <VisionWorkspace />}
          {activeWorkspace === "transcription" && <TranscriptionWorkspace />}
          {activeWorkspace === "speech" && <SpeechWorkspace />}
          {activeWorkspace === "agents" && <AgentsWorkspace />}
          {activeWorkspace === "safety" && <SafetyWorkspace />}
          {activeWorkspace === "batch" && <BatchWorkspace />}
        </main>

        {activeWorkspace === "chat" && <ParametersPanel />}
      </div>

      <ApiKeyModal />
      <CodeExportModal />
    </div>
  );
}

export default function HomePage() {
  return (
    <ThemeProvider>
      <ApiKeyProvider>
        <WorkspaceProvider>
          <WorkspaceShell />
        </WorkspaceProvider>
      </ApiKeyProvider>
    </ThemeProvider>
  );
}
