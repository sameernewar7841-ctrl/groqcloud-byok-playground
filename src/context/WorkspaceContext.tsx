"use client";

import React, { createContext, useContext, useState } from "react";
import { TabId, Hyperparameters } from "@/types/groq";

interface WorkspaceContextType {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isInspectorOpen: boolean;
  setIsInspectorOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  hyperparameters: Hyperparameters;
  setHyperparameters: React.Dispatch<React.SetStateAction<Hyperparameters>>;
  updateHyperparameter: <K extends keyof Hyperparameters>(key: K, value: Hyperparameters[K]) => void;
  isCodeModalOpen: boolean;
  setIsCodeModalOpen: (open: boolean) => void;
  latestTelemetry: {
    tokensPerSecond: number;
    timeToFirstTokenMs: number;
    totalLatencyMs: number;
    promptTokens: number;
    completionTokens: number;
    cachedTokens: number;
    totalTokens: number;
    retries?: number;
  };
  setLatestTelemetry: (telemetry: WorkspaceContextType["latestTelemetry"]) => void;
}

const defaultJsonSchema = JSON.stringify(
  {
    type: "object",
    properties: {
      summary: {
        type: "string",
        description: "Concise summary of the response",
      },
      action_items: {
        type: "array",
        items: { type: "string" },
        description: "List of actionable steps",
      },
      confidence_score: {
        type: "number",
        description: "Confidence from 0.0 to 1.0",
      },
    },
    required: ["summary", "action_items", "confidence_score"],
    additionalProperties: false,
  },
  null,
  2
);

const defaultHyperparameters: Hyperparameters = {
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
  jsonSchemaConfig: {
    name: "output_schema",
    schema: defaultJsonSchema,
    strict: true,
  },
  responseFormat: "text",
  browserSearchEnabled: false,
  codeInterpreterEnabled: false,
  prescreenWithGuardrail: false,
};

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<TabId>("chat-reasoning");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(true);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    "You are an expert AI assistant accelerated on Groq LPUs. Provide clear, accurate, and concise responses."
  );
  const [hyperparameters, setHyperparameters] = useState<Hyperparameters>(defaultHyperparameters);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState<boolean>(false);
  const [latestTelemetry, setLatestTelemetry] = useState<WorkspaceContextType["latestTelemetry"]>({
    tokensPerSecond: 0,
    timeToFirstTokenMs: 0,
    totalLatencyMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    cachedTokens: 0,
    totalTokens: 0,
    retries: 0,
  });

  const updateHyperparameter = <K extends keyof Hyperparameters>(key: K, value: Hyperparameters[K]) => {
    setHyperparameters((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  return (
    <WorkspaceContext.Provider
      value={{
        activeTab,
        setActiveTab,
        isSidebarOpen,
        setIsSidebarOpen,
        isInspectorOpen,
        setIsInspectorOpen,
        systemPrompt,
        setSystemPrompt,
        hyperparameters,
        setHyperparameters,
        updateHyperparameter,
        isCodeModalOpen,
        setIsCodeModalOpen,
        latestTelemetry,
        setLatestTelemetry,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
