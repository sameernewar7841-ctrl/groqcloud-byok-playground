"use client";

import React, { useState, useEffect } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { ToolDefinition, ToolCall, ChatMessage, McpServerConfig } from "@/types/groq";
import { PRESET_TOOLS } from "@/lib/presets";
import { SpotlightCard } from "@/components/reactbits/SpotlightCard";
import { Magnet } from "@/components/reactbits/Magnet";
import {
  Wrench,
  Cpu,
  Play,
  Plus,
  Trash2,
  Code2,
  Check,
  Copy,
  ChevronRight,
  ChevronDown,
  Loader2,
  Send,
  Sparkles,
  Zap,
  Globe,
  Terminal,
  Server,
  Layers,
  Clock,
  Calculator,
  ExternalLink,
  Shield,
  FileCode,
} from "lucide-react";

const BUILT_IN_LOCAL_TOOLS: ToolDefinition[] = [
  {
    name: "get_current_time",
    description: "Get the exact current ISO timestamp, local formatted time, and timezone executed live on the Vercel backend.",
    parameters: {
      type: "object",
      properties: {
        timezone: {
          type: "string",
          description: "IANA timezone string, e.g. 'America/New_York', 'Europe/London', or 'Asia/Tokyo'",
        },
      },
    },
  },
  {
    name: "evaluate_math_expression",
    description: "Safely evaluate arithmetic and scientific expressions (e.g., '(45 * 12) / sqrt(144)') inside Vercel serverless functions.",
    parameters: {
      type: "object",
      properties: {
        expression: {
          type: "string",
          description: "Mathematical expression string to evaluate",
        },
      },
      required: ["expression"],
    },
  },
];

const PRESET_GOOGLE_CONNECTORS: McpServerConfig[] = [
  {
    id: "gworkspace-gmail",
    label: "Gmail Connector (OAuth 2.0)",
    url: "https://connectors.groq.com/google/gmail/v1/sse",
    isActive: false,
    type: "google_workspace",
    service: "gmail",
  },
  {
    id: "gworkspace-calendar",
    label: "Google Calendar Connector",
    url: "https://connectors.groq.com/google/calendar/v1/sse",
    isActive: false,
    type: "google_workspace",
    service: "calendar",
  },
  {
    id: "gworkspace-drive",
    label: "Google Drive File Connector",
    url: "https://connectors.groq.com/google/drive/v1/sse",
    isActive: false,
    type: "google_workspace",
    service: "drive",
  },
];

export function AgentsToolsTab() {
  const { apiKey, activeModel, setIsKeyModalOpen } = useApiKey();
  const { setLatestTelemetry } = useWorkspace();

  // Sub-navigation: "Local & Built-In Tools" vs "Remote MCP & Connectors"
  const [activeSubTab, setActiveSubTab] = useState<"tools_chat" | "mcp_registry">("tools_chat");

  // Groq Server-Side Built-In Tools
  const [browserSearchEnabled, setBrowserSearchEnabled] = useState<boolean>(true);
  const [codeInterpreterEnabled, setCodeInterpreterEnabled] = useState<boolean>(true);

  // Local Function Definitions
  const [tools, setTools] = useState<ToolDefinition[]>([
    ...BUILT_IN_LOCAL_TOOLS,
    ...PRESET_TOOLS,
  ]);
  const [selectedToolIndex, setSelectedToolIndex] = useState<number>(0);
  const [customToolJson, setCustomToolJson] = useState<string>("");
  const [customToolError, setCustomToolError] = useState<string | null>(null);

  // MCP Servers State
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("groq_mcp_servers");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {}
      }
    }
    return PRESET_GOOGLE_CONNECTORS;
  });

  // New MCP Server Form
  const [newMcpLabel, setNewMcpLabel] = useState("");
  const [newMcpUrl, setNewMcpUrl] = useState("");
  const [newMcpAuth, setNewMcpAuth] = useState("");

  // Agent Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "agent-init",
      role: "assistant",
      content: "I am an autonomous agent equipped with Groq server-side tools (Browser Search, Python Interpreter) and local Vercel execution tools (get_current_time, evaluate_math_expression). What problem would you like me to solve?",
      timestamp: 0,
    },
  ]);
  const [input, setInput] = useState<string>(
    "What is the current time in Tokyo, and compute the value of sqrt(144) * 25?"
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [pendingToolCalls, setPendingToolCalls] = useState<ToolCall[] | null>(null);

  // Sync MCP to localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("groq_mcp_servers", JSON.stringify(mcpServers));
    }
  }, [mcpServers]);

  const toggleMcpServer = (id: string) => {
    setMcpServers((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s))
    );
  };

  const handleAddMcpServer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMcpLabel.trim() || !newMcpUrl.trim()) return;

    const newServer: McpServerConfig = {
      id: `mcp-${Date.now()}`,
      label: newMcpLabel.trim(),
      url: newMcpUrl.trim(),
      authHeader: newMcpAuth.trim() || undefined,
      isActive: true,
      type: "custom",
    };

    setMcpServers((prev) => [...prev, newServer]);
    setNewMcpLabel("");
    setNewMcpUrl("");
    setNewMcpAuth("");
  };

  const handleDeleteMcpServer = (id: string) => {
    setMcpServers((prev) => prev.filter((s) => s.id !== id));
  };

  const handleExecuteLocalTool = async (toolCall: ToolCall) => {
    const fnName = toolCall.function.name;
    const args = toolCall.function.arguments;

    try {
      const res = await fetch("/api/groq/tools/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toolName: fnName,
          arguments: args,
        }),
      });

      const data = await res.json();
      return JSON.stringify(data.result || data);
    } catch {
      return JSON.stringify({ error: `Execution of ${fnName} failed on Vercel route handler` });
    }
  };

  const handleSendAgentMessage = async () => {
    if (!input.trim() || isLoading) return;
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);

    const startTime = Date.now();

    try {
      // Build tool declarations
      const formattedTools = tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));

      const res = await fetch("/api/groq/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: activeModel.includes("whisper") || activeModel.includes("guard")
            ? "llama-3.3-70b-versatile"
            : activeModel,
          messages: newMessages.map((m) => {
            const base: any = { role: m.role, content: m.content };
            if (m.tool_calls) base.tool_calls = m.tool_calls;
            if (m.tool_call_id) base.tool_call_id = m.tool_call_id;
            return base;
          }),
          tools: formattedTools,
          tool_choice: "auto",
          browser_search: browserSearchEnabled,
          code_interpreter: codeInterpreterEnabled,
          stream: false,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP error ${res.status}`);
      }

      const choice = data.choices?.[0];
      const latencyMs = Date.now() - startTime;
      const completionTokens = data.usage?.completion_tokens || 0;
      const tokPerSec =
        latencyMs > 0 && completionTokens > 0
          ? Math.round(completionTokens / (latencyMs / 1000))
          : 0;

      if (choice?.message?.tool_calls && choice.message.tool_calls.length > 0) {
        // Model generated tool call
        const assistantToolMsg: ChatMessage = {
          id: `asst-${Date.now()}`,
          role: "assistant",
          content: choice.message.content || "",
          tool_calls: choice.message.tool_calls,
          timestamp: Date.now(),
          metrics: {
            tokensPerSecond: tokPerSec,
            timeToFirstTokenMs: latencyMs,
            totalLatencyMs: latencyMs,
            promptTokens: data.usage?.prompt_tokens,
            completionTokens,
            cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens || 0,
            totalTokens: data.usage?.total_tokens,
          },
        };

        setMessages([...newMessages, assistantToolMsg]);
        setPendingToolCalls(choice.message.tool_calls);
      } else {
        const assistantMsg: ChatMessage = {
          id: `asst-${Date.now()}`,
          role: "assistant",
          content: choice?.message?.content || "",
          timestamp: Date.now(),
          metrics: {
            tokensPerSecond: tokPerSec,
            timeToFirstTokenMs: latencyMs,
            totalLatencyMs: latencyMs,
            promptTokens: data.usage?.prompt_tokens,
            completionTokens,
            cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens || 0,
            totalTokens: data.usage?.total_tokens,
          },
        };
        setMessages([...newMessages, assistantMsg]);
      }
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Agent error: ${err instanceof Error ? err.message : "Inference failed"}`,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteToolAndResume = async (toolCall: ToolCall) => {
    if (!apiKey) return;
    setIsLoading(true);

    // Execute tool on Vercel backend route
    const toolOutput = await handleExecuteLocalTool(toolCall);

    const toolMsg: ChatMessage = {
      id: `tool-${Date.now()}`,
      role: "tool",
      content: toolOutput,
      tool_call_id: toolCall.id,
      name: toolCall.function.name,
      timestamp: Date.now(),
    };

    const newMessages = [...messages, toolMsg];
    setMessages(newMessages);
    setPendingToolCalls(null);

    const startTime = Date.now();

    try {
      const res = await fetch("/api/groq/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model: activeModel.includes("whisper") || activeModel.includes("guard")
            ? "llama-3.3-70b-versatile"
            : activeModel,
          messages: newMessages.map((m) => {
            const base: any = { role: m.role, content: m.content };
            if (m.tool_calls) base.tool_calls = m.tool_calls;
            if (m.tool_call_id) base.tool_call_id = m.tool_call_id;
            return base;
          }),
          stream: false,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tool synthesis failed");

      const choice = data.choices?.[0];
      const latencyMs = Date.now() - startTime;
      const compTokens = data.usage?.completion_tokens || 0;
      const tokPerSec =
        latencyMs > 0 && compTokens > 0
          ? Math.round(compTokens / (latencyMs / 1000))
          : 0;

      const finalAssistantMsg: ChatMessage = {
        id: `asst-final-${Date.now()}`,
        role: "assistant",
        content: choice?.message?.content || "",
        timestamp: Date.now(),
        metrics: {
          tokensPerSecond: tokPerSec,
          timeToFirstTokenMs: latencyMs,
          totalLatencyMs: latencyMs,
          promptTokens: data.usage?.prompt_tokens,
          completionTokens: compTokens,
          cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens || 0,
          totalTokens: data.usage?.total_tokens,
        },
      };

      setMessages([...newMessages, finalAssistantMsg]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Synthesis error: ${err instanceof Error ? err.message : "Tool completion failed"}`,
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full bg-transparent overflow-hidden select-none">
      {/* Tab Sub-Header */}
      <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/40 backdrop-blur-md">
        <div className="flex items-center gap-1.5 bg-zinc-200/70 dark:bg-zinc-900 p-0.5 rounded-lg border border-zinc-300 dark:border-zinc-800">
          <button
            onClick={() => setActiveSubTab("tools_chat")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-all ${
              activeSubTab === "tools_chat"
                ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs font-semibold"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Agent Workspace & Tool Calling</span>
          </button>

          <button
            onClick={() => setActiveSubTab("mcp_registry")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-all ${
              activeSubTab === "mcp_registry"
                ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 shadow-xs font-semibold"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <Server className="w-3.5 h-3.5 text-[#F55036]" />
            <span>Remote MCP & Google Workspace Connectors</span>
          </button>
        </div>

        {/* Server-Side Built-in Tools Toggles */}
        <div className="hidden lg:flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={browserSearchEnabled}
              onChange={(e) => setBrowserSearchEnabled(e.target.checked)}
              className="accent-[#F55036]"
            />
            <span className="font-mono text-[11px] flex items-center gap-1">
              <Globe className="w-3 h-3 text-zinc-400" />
              <span>Exa Web Search</span>
            </span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={codeInterpreterEnabled}
              onChange={(e) => setCodeInterpreterEnabled(e.target.checked)}
              className="accent-[#F55036]"
            />
            <span className="font-mono text-[11px] flex items-center gap-1">
              <Terminal className="w-3 h-3 text-zinc-400" />
              <span>Python Code Sandbox</span>
            </span>
          </label>
        </div>
      </div>

      {/* Main Body */}
      {activeSubTab === "tools_chat" ? (
        <div className="flex-1 min-w-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Panel: Tools Definitions & Vercel Execution Test */}
          <div className="w-full lg:w-96 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950 flex flex-col shrink-0 overflow-y-auto">
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Tool Registry ({tools.length} available)
              </span>
            </div>

            <div className="p-3 space-y-3 flex-1 flex flex-col">
              {/* Tool Pill Switcher */}
              <div className="flex flex-wrap gap-1.5">
                {tools.map((t, idx) => (
                  <button
                    key={t.name}
                    onClick={() => setSelectedToolIndex(idx)}
                    className={`px-2 py-0.5 text-xs font-mono rounded border transition-all ${
                      selectedToolIndex === idx
                        ? "bg-[#F55036]/10 border-[#F55036]/50 text-[#F55036] font-semibold"
                        : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>

              {/* Active Tool Inspector Card */}
              {tools[selectedToolIndex] && (
                <SpotlightCard
                  spotlightColor="rgba(245, 80, 54, 0.15)"
                  className="space-y-2.5 flex-1 flex flex-col p-3 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100">
                      {tools[selectedToolIndex].name}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Vercel Backend Ready
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {tools[selectedToolIndex].description}
                  </p>

                  <div className="flex-1 flex flex-col pt-1">
                    <span className="text-[10px] font-mono uppercase text-zinc-400 mb-1">
                      JSON Schema Definition:
                    </span>
                    <div className="p-2.5 rounded bg-zinc-950 font-mono text-[11px] text-zinc-300 overflow-auto max-h-48 border border-zinc-800">
                      <pre>{JSON.stringify(tools[selectedToolIndex].parameters, null, 2)}</pre>
                    </div>
                  </div>
                </SpotlightCard>
              )}
            </div>
          </div>

          {/* Right Panel: Interactive Agent Chat Loop */}
          <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-zinc-950 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
              {messages.map((m) => {
                const isUser = m.role === "user";
                const isTool = m.role === "tool";

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col space-y-1.5 ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div className="flex items-center gap-2 px-1 text-[11px] font-mono text-zinc-400">
                      <span className="font-semibold uppercase tracking-wider text-zinc-500">
                        {isUser ? "User" : isTool ? "Tool Return (Vercel Engine)" : "Agent LPU"}
                      </span>
                      <span>•</span>
                      <span>{m.timestamp > 0 ? new Date(m.timestamp).toLocaleTimeString() : "Ready"}</span>
                    </div>

                    <div
                      className={`max-w-2xl rounded-xl p-4 text-xs select-text ${
                        isUser
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700/80"
                          : isTool
                          ? "bg-zinc-950 text-emerald-400 border border-zinc-800 font-mono w-full"
                          : "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-xs w-full"
                      }`}
                    >
                      {/* Tool Calls from Model */}
                      {m.tool_calls && m.tool_calls.length > 0 && (
                        <div className="space-y-2 mb-3">
                          <span className="text-[10px] font-mono uppercase text-[#F55036] font-semibold flex items-center gap-1">
                            <Wrench className="w-3 h-3" />
                            <span>Executed Tool Call ({m.tool_calls.length})</span>
                          </span>

                          {m.tool_calls.map((tc) => (
                            <div
                              key={tc.id}
                              className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 font-mono text-xs space-y-2"
                            >
                              <div className="flex items-center justify-between text-zinc-300">
                                <span className="font-semibold text-[#F55036] flex items-center gap-1.5">
                                  {tc.function.name === "get_current_time" ? (
                                    <Clock className="w-3.5 h-3.5" />
                                  ) : tc.function.name === "evaluate_math_expression" ? (
                                    <Calculator className="w-3.5 h-3.5" />
                                  ) : (
                                    <Code2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>{tc.function.name}</span>
                                </span>
                                <span className="text-[10px] text-zinc-500">id: {tc.id}</span>
                              </div>

                              <pre className="text-[11px] text-zinc-300 bg-zinc-900/60 p-2 rounded">
                                {tc.function.arguments}
                              </pre>

                              {/* Interactive Execution Button on Vercel Backend */}
                              {pendingToolCalls?.some((p) => p.id === tc.id) && (
                                <div className="pt-1 flex items-center justify-end">
                                  <button
                                    onClick={() => handleExecuteToolAndResume(tc)}
                                    disabled={isLoading}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-mono flex items-center gap-1.5 shadow-xs transition-colors"
                                  >
                                    {isLoading ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Play className="w-3 h-3 fill-current" />
                                    )}
                                    <span>Execute on Vercel & Return to Agent</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Content */}
                      <div className="whitespace-pre-wrap font-sans text-xs sm:text-[13px] leading-relaxed">
                        {m.content}
                      </div>

                      {/* Telemetry */}
                      {m.metrics && (
                        <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-3 text-[10px] font-mono text-zinc-500">
                          {m.metrics.tokensPerSecond ? (
                            <span className="text-[#F55036] font-semibold flex items-center gap-1">
                              <Zap className="w-3 h-3" />
                              <span>{m.metrics.tokensPerSecond} tok/s</span>
                            </span>
                          ) : null}
                          {m.metrics.totalLatencyMs ? (
                            <span>{m.metrics.totalLatencyMs}ms</span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Input Box */}
            <div className="p-3 md:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 w-full min-w-0">
              <div className="w-full max-w-3xl mx-auto flex items-center gap-2 min-w-0">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendAgentMessage();
                    }
                  }}
                  placeholder="Ask a question that triggers built-in or local tools..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-sans bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden focus:border-[#F55036]"
                />

                <Magnet padding={20} magnetStrength={0.2}>
                  <button
                    onClick={handleSendAgentMessage}
                    disabled={isLoading || !input.trim()}
                    className="px-4 py-2 bg-[#F55036] hover:bg-[#E04027] text-white disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Run Agent</span>
                  </button>
                </Magnet>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =================== SUB-TAB: MCP REGISTRY & CONNECTORS =================== */
        <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6 overflow-y-auto">
          {/* Google Workspace Pre-Built OAuth Connectors */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#F55036]" />
                  <span>Groq Pre-Built OAuth 2.0 Google Workspace Connectors</span>
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Routed natively through the Responses API (/v1/responses) for multi-step calendar, inbox, and file workflows.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {PRESET_GOOGLE_CONNECTORS.map((conn) => {
                const current = mcpServers.find((s) => s.id === conn.id);
                const isEnabled = current?.isActive ?? false;

                return (
                  <div
                    key={conn.id}
                    onClick={() => toggleMcpServer(conn.id)}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                      isEnabled
                        ? "border-[#F55036] bg-[#F55036]/5 dark:bg-[#F55036]/10"
                        : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {conn.label}
                      </span>
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={() => {}}
                        className="accent-[#F55036]"
                      />
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 block truncate">
                      {conn.url}
                    </span>
                    <span className="text-[10px] text-zinc-500 mt-2 block">
                      {isEnabled ? "Connected via Responses API" : "Click to Enable"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Remote MCP Server Registration Form */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4 shadow-xs">
            <div className="border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Server className="w-4 h-4 text-[#F55036]" />
                <span>Register Remote Model Context Protocol (MCP) Server</span>
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Connect external tool servers. Authentication headers remain strictly in browser localStorage.
              </p>
            </div>

            <form onSubmit={handleAddMcpServer} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  Server Label
                </label>
                <input
                  type="text"
                  placeholder="e.g. Internal DB Query MCP"
                  value={newMcpLabel}
                  onChange={(e) => setNewMcpLabel(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#F55036]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  SSE / HTTP Endpoint URL
                </label>
                <input
                  type="url"
                  placeholder="https://mcp.domain.com/sse"
                  value={newMcpUrl}
                  onChange={(e) => setNewMcpUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#F55036]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  Auth Header (Optional Bearer Token)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    placeholder="Bearer eyJhbGciOi..."
                    value={newMcpAuth}
                    onChange={(e) => setNewMcpAuth(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-[#F55036]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-[#F55036] hover:bg-[#E04027] text-white text-xs font-medium rounded-md shrink-0 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Configured MCP Servers List */}
            <div className="space-y-2 pt-2">
              <span className="text-[10px] font-mono uppercase text-zinc-400">
                Active MCP Connections ({mcpServers.filter((s) => s.type === "custom").length})
              </span>

              <div className="space-y-1.5">
                {mcpServers
                  .filter((s) => s.type === "custom")
                  .map((server) => (
                    <div
                      key={server.id}
                      className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {server.label}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            Active
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-zinc-500 block">
                          {server.url}
                        </span>
                      </div>

                      <button
                        onClick={() => handleDeleteMcpServer(server.id)}
                        className="p-1 text-zinc-400 hover:text-red-500 rounded"
                        title="Delete MCP server"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
