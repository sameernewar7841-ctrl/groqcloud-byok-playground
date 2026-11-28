"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { DEFAULT_JSON_SCHEMA } from "@/lib/presets";
import {
  ChatMessage,
  Hyperparameters,
  McpServerConfig,
  NormalizedRequestSpec,
  PlaygroundMode,
  PresetExample,
  RunTelemetry,
  ToolDefinition,
  WorkspaceId,
} from "@/types/groq";
import { useApiKey } from "./ApiKeyContext";

export const DEFAULT_HYPERPARAMETERS: Hyperparameters = {
  temperature: 0.7,
  maxTokens: 2048,
  topP: 1,
  stream: true,
  stopSequences: [],
  seed: undefined,
  serviceTier: "on_demand",
  reasoningEffort: "medium",
  reasoningFormat: "parsed",
  structuredOutputMode: "off",
  jsonSchemaConfig: {
    name: "structured_output",
    strict: true,
    schema: DEFAULT_JSON_SCHEMA,
  },
  assistantPrefillEnabled: false,
  assistantPrefill: "",
  apiMode: "chat",
  browserSearchEnabled: false,
  codeInterpreterEnabled: false,
  parallelToolCalls: true,
  safetyScreenEnabled: false,
};

export const INITIAL_CUSTOM_TOOLS: ToolDefinition[] = [
  {
    id: "tool_get_time",
    name: "get_current_time",
    description: "Get the current UTC date and time for a timezone label.",
    enabledInChat: false,
    parameters: {
      type: "object",
      properties: {
        timezone: {
          type: "string",
          description: "IANA timezone name such as UTC or America/New_York",
        },
      },
      required: ["timezone"],
    },
  },
  {
    id: "tool_eval_math",
    name: "evaluate_math_expression",
    description: "Evaluate a safe arithmetic expression and return the numeric result.",
    enabledInChat: false,
    parameters: {
      type: "object",
      properties: {
        expression: {
          type: "string",
          description: "Arithmetic expression such as (42 * 18) / 3",
        },
      },
      required: ["expression"],
    },
  },
];

interface WorkspaceContextType {
  activeWorkspace: WorkspaceId;
  setActiveWorkspace: (id: WorkspaceId) => void;
  playgroundMode: PlaygroundMode;
  setPlaygroundMode: (mode: PlaygroundMode) => void;
  isParametersOpen: boolean;
  setIsParametersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isMobileParamsOpen: boolean;
  setIsMobileParamsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  systemPrompt: string;
  setSystemPrompt: (text: string) => void;
  isSystemRowOpen: boolean;
  setIsSystemRowOpen: React.Dispatch<React.SetStateAction<boolean>>;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  composerDraft: string;
  setComposerDraft: (text: string) => void;
  composerImages: string[];
  setComposerImages: React.Dispatch<React.SetStateAction<string[]>>;
  hyperparameters: Hyperparameters;
  setHyperparameters: React.Dispatch<React.SetStateAction<Hyperparameters>>;
  resetHyperparameters: () => void;
  customTools: ToolDefinition[];
  setCustomTools: React.Dispatch<React.SetStateAction<ToolDefinition[]>>;
  mcpServers: McpServerConfig[];
  setMcpServers: React.Dispatch<React.SetStateAction<McpServerConfig[]>>;
  latestTelemetry: RunTelemetry | null;
  setLatestTelemetry: (t: RunTelemetry | null) => void;
  isCodeModalOpen: boolean;
  codeModalSpec: NormalizedRequestSpec | null;
  openCodeModal: (spec?: NormalizedRequestSpec | null) => void;
  closeCodeModal: () => void;
  applyPreset: (preset: PresetExample) => void;
  clearConversation: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined
);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { setSelectedModel, models } = useApiKey();

  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>("chat");
  const [playgroundMode, setPlaygroundMode] = useState<PlaygroundMode>("chat");
  const [isParametersOpen, setIsParametersOpen] = useState<boolean>(true);
  const [isMobileParamsOpen, setIsMobileParamsOpen] = useState<boolean>(false);
  const [systemPrompt, setSystemPrompt] = useState<string>("");
  const [isSystemRowOpen, setIsSystemRowOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composerDraft, setComposerDraft] = useState<string>("");
  const [composerImages, setComposerImages] = useState<string[]>([]);
  const [hyperparameters, setHyperparameters] = useState<Hyperparameters>(
    DEFAULT_HYPERPARAMETERS
  );
  const [customTools, setCustomTools] =
    useState<ToolDefinition[]>(INITIAL_CUSTOM_TOOLS);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [latestTelemetry, setLatestTelemetry] = useState<RunTelemetry | null>(
    null
  );
  const [isCodeModalOpen, setIsCodeModalOpen] = useState<boolean>(false);
  const [codeModalSpec, setCodeModalSpec] =
    useState<NormalizedRequestSpec | null>(null);

  const resetHyperparameters = useCallback(() => {
    setHyperparameters(DEFAULT_HYPERPARAMETERS);
  }, []);

  const openCodeModal = useCallback((spec?: NormalizedRequestSpec | null) => {
    setCodeModalSpec(spec ?? null);
    setIsCodeModalOpen(true);
  }, []);

  const closeCodeModal = useCallback(() => {
    setIsCodeModalOpen(false);
  }, []);

  const clearConversation = useCallback(() => {
    setMessages([]);
    setLatestTelemetry(null);
  }, []);

  const applyPreset = useCallback(
    (preset: PresetExample) => {
      setActiveWorkspace(preset.workspace);
      if (preset.workspace === "chat") {
        setPlaygroundMode("chat");
        if (preset.systemPrompt) {
          setSystemPrompt(preset.systemPrompt);
          setIsSystemRowOpen(true);
        }
        setComposerDraft(preset.prompt);
      }

      if (models.some((m) => m.id === preset.model)) {
        setSelectedModel(preset.model);
      }

      if (preset.recommendedSettings) {
        setHyperparameters((prev) => ({
          ...prev,
          ...preset.recommendedSettings,
          jsonSchemaConfig:
            preset.recommendedSettings?.jsonSchemaConfig ||
            prev.jsonSchemaConfig,
        }));
      }
    },
    [models, setSelectedModel]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        activeWorkspace,
        setActiveWorkspace,
        playgroundMode,
        setPlaygroundMode,
        isParametersOpen,
        setIsParametersOpen,
        isMobileParamsOpen,
        setIsMobileParamsOpen,
        systemPrompt,
        setSystemPrompt,
        isSystemRowOpen,
        setIsSystemRowOpen,
        messages,
        setMessages,
        composerDraft,
        setComposerDraft,
        composerImages,
        setComposerImages,
        hyperparameters,
        setHyperparameters,
        resetHyperparameters,
        customTools,
        setCustomTools,
        mcpServers,
        setMcpServers,
        latestTelemetry,
        setLatestTelemetry,
        isCodeModalOpen,
        codeModalSpec,
        openCodeModal,
        closeCodeModal,
        applyPreset,
        clearConversation,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
