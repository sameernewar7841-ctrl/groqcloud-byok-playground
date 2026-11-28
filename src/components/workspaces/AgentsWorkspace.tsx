"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Code2,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { parseErrorResponse } from "@/lib/groq-client";
import { validateJsonSchemaInput } from "@/lib/groq-request";
import {
  getModelCapabilities,
  isChatModel,
  isModelRetired,
} from "@/lib/models";
import { McpServerConfig, ToolCall } from "@/types/groq";

interface TraceEntry {
  id: string;
  label: string;
  detail: string;
}

export function AgentsWorkspace() {
  const { apiKey, isConnected, models, selectedModel, setSelectedModel, openKeyModal } =
    useApiKey();
  const { customTools, setCustomTools, mcpServers, setMcpServers, openCodeModal } =
    useWorkspace();

  const [subMode, setSubMode] = useState<"functions" | "mcp">("functions");
  const [prompt, setPrompt] = useState(
    "What is the UTC time right now, and what is (128 * 45) / 3?"
  );
  const [useBrowserSearch, setUseBrowserSearch] = useState(false);
  const [newToolName, setNewToolName] = useState("");
  const [newToolDesc, setNewToolDesc] = useState("");
  const [newToolSchema, setNewToolSchema] = useState(
    JSON.stringify(
      {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
      null,
      2
    )
  );
  const [schemaErr, setSchemaErr] = useState<string | null>(null);

  const [mcpLabel, setMcpLabel] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");

  const [isRunning, setIsRunning] = useState(false);
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const [finalAnswer, setFinalAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);

  const toolModels = useMemo(
    () =>
      models.filter((m) => {
        if (!isChatModel(m.id) || isModelRetired(m.id)) return false;
        return getModelCapabilities(m.id, m).supportsTools;
      }),
    [models]
  );

  const activeCaps = getModelCapabilities(selectedModel);

  const handleAddFunctionTool = () => {
    const cleanName = newToolName.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanName) {
      setSchemaErr("Tool name is required.");
      return;
    }
    const check = validateJsonSchemaInput(newToolSchema);
    if (!check.valid || !check.parsed) {
      setSchemaErr(check.error || "Invalid JSON schema.");
      return;
    }
    setSchemaErr(null);
    setCustomTools((prev) => [
      ...prev,
      {
        id: `tool_${Date.now()}`,
        name: cleanName,
        description: newToolDesc.trim() || `Execute ${cleanName}`,
        parameters: check.parsed!,
      },
    ]);
    setNewToolName("");
    setNewToolDesc("");
  };

  const handleAddMcp = () => {
    if (!mcpLabel.trim() || !mcpUrl.trim()) return;
    const next: McpServerConfig = {
      id: `mcp_${Date.now()}`,
      serverLabel: mcpLabel.trim(),
      serverUrl: mcpUrl.trim(),
      requireApproval: "never",
      enabled: true,
    };
    setMcpServers((prev) => [...prev, next]);
    setMcpLabel("");
    setMcpUrl("");
  };

  const handleRunAgent = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!apiKey) {
      openKeyModal();
      return;
    }
    if (!prompt.trim()) return;

    setError(null);
    setTrace([]);
    setFinalAnswer("");
    setIsRunning(true);

    try {
      if (subMode === "mcp") {
        const enabledServers = mcpServers
          .filter((s) => s.enabled)
          .map((s) => ({
            type: "mcp",
            server_label: s.serverLabel,
            server_url: s.serverUrl,
            require_approval: s.requireApproval,
          }));

        const res = await fetch("/api/groq/responses", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-groq-api-key": apiKey,
          },
          body: JSON.stringify({
            model: selectedModel,
            input: prompt.trim(),
            stream: false,
            tools: enabledServers,
          }),
        });

        if (!res.ok) {
          const parsed = await parseErrorResponse(res);
          setError(parsed.message);
          return;
        }
        const data = await res.json();
        setTrace([
          {
            id: "mcp_raw",
            label: "Responses API",
            detail: JSON.stringify(data?.output || data, null, 2),
          },
        ]);
        setFinalAnswer(
          typeof data?.output_text === "string"
            ? data.output_text
            : JSON.stringify(data?.output?.[0] || data, null, 2)
        );
        return;
      }

      // Function calling loop (/api/groq/chat + /api/groq/tools/execute)
      const apiTools = customTools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));

      const conversation: Record<string, unknown>[] = [
        { role: "user", content: prompt.trim() },
      ];

      for (let step = 0; step < 4; step++) {
        const res = await fetch("/api/groq/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-groq-api-key": apiKey,
          },
          body: JSON.stringify({
            model: selectedModel,
            messages: conversation,
            tools: apiTools,
            browser_search: useBrowserSearch && activeCaps.supportsBuiltInTools,
            stream: false,
          }),
        });

        if (!res.ok) {
          const parsed = await parseErrorResponse(res);
          setError(parsed.message);
          return;
        }

        const data = await res.json();
        const message = data?.choices?.[0]?.message;
        const toolCalls: ToolCall[] = Array.isArray(message?.tool_calls)
          ? message.tool_calls
          : [];

        if (toolCalls.length === 0) {
          setFinalAnswer(message?.content || "");
          break;
        }

        conversation.push({
          role: "assistant",
          content: message?.content || "",
          tool_calls: toolCalls,
        });

        for (const call of toolCalls) {
          setTrace((prev) => [
            ...prev,
            {
              id: `${call.id}_call`,
              label: `Tool call: ${call.function.name}`,
              detail: call.function.arguments,
            },
          ]);

          let execOutput = JSON.stringify({
            note: `Simulated response for custom tool ${call.function.name}`,
          });

          const execRes = await fetch("/api/groq/tools/execute", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              toolName: call.function.name,
              arguments: call.function.arguments,
            }),
          });
          if (execRes.ok) {
            const execJson = await execRes.json();
            execOutput = JSON.stringify(execJson);
          }

          setTrace((prev) => [
            ...prev,
            {
              id: `${call.id}_res`,
              label: `Tool result: ${call.function.name}`,
              detail: execOutput,
            },
          ]);

          conversation.push({
            role: "tool",
            tool_call_id: call.id,
            name: call.function.name,
            content: execOutput,
          });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent execution failed.");
    } finally {
      setIsRunning(false);
    }
  };

  const handleViewCode = () => {
    if (subMode === "mcp") {
      openCodeModal({
        title: "Responses API + Remote MCP",
        endpointPath: "/openai/v1/responses",
        upstreamUrl: "https://api.groq.com/openai/v1/responses",
        method: "POST",
        model: selectedModel,
        bodyType: "json",
        payload: {
          model: selectedModel,
          input: prompt.trim() || "Hello!",
          tools: mcpServers
            .filter((s) => s.enabled)
            .map((s) => ({
              type: "mcp",
              server_label: s.serverLabel,
              server_url: s.serverUrl,
              require_approval: s.requireApproval,
            })),
        },
        pythonMethod: "responses",
      });
    } else {
      openCodeModal({
        title: "Function Tool Calling",
        endpointPath: "/openai/v1/chat/completions",
        upstreamUrl: "https://api.groq.com/openai/v1/chat/completions",
        method: "POST",
        model: selectedModel,
        bodyType: "json",
        payload: {
          model: selectedModel,
          messages: [{ role: "user", content: prompt.trim() || "Hello!" }],
          tools: [
            ...(useBrowserSearch && activeCaps.supportsBuiltInTools
              ? [{ type: "browser_search" }]
              : []),
            ...customTools.map((t) => ({
              type: "function",
              function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              },
            })),
          ],
          tool_choice: "auto",
        },
        pythonMethod: "chat",
      });
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setSubMode("functions")}
              className={`rounded-md px-2.5 py-1 text-[14px] font-medium ${
                subMode === "functions"
                  ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Function tools
            </button>
            <button
              type="button"
              onClick={() => setSubMode("mcp")}
              className={`rounded-md px-2.5 py-1 text-[14px] font-medium ${
                subMode === "mcp"
                  ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Remote MCP
            </button>
          </div>

          <label htmlFor="agent-model-select" className="sr-only">
            Agent model
          </label>
          <select
            id="agent-model-select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="h-8 max-w-[260px] truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[13px] text-[var(--text-ink)]"
          >
            {toolModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleViewCode}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] font-medium text-[var(--text-ink)]"
        >
          <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span>View code</span>
        </button>
      </div>

      <div className="mx-auto grid w-full max-w-5xl gap-5 p-4 sm:p-6 lg:grid-cols-12">
        {/* Left: Tools / MCP Configuration */}
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
          {subMode === "functions" ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
                  Declared functions ({customTools.length})
                </h2>
                {activeCaps.supportsBuiltInTools && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <input
                      type="checkbox"
                      checked={useBrowserSearch}
                      onChange={(e) => setUseBrowserSearch(e.target.checked)}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>+ Browser Search</span>
                  </label>
                )}
              </div>

              <div className="space-y-2">
                {customTools.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-semibold text-[var(--text-ink)]">
                        {tool.name}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {tool.description}
                      </p>
                      <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-subtle)]">
                        <input
                          type="checkbox"
                          checked={Boolean(tool.enabledInChat)}
                          onChange={(e) =>
                            setCustomTools((prev) =>
                              prev.map((x) =>
                                x.id === tool.id
                                  ? { ...x, enabledInChat: e.target.checked }
                                  : x
                              )
                            )
                          }
                          className="accent-[var(--accent-primary)]"
                        />
                        <span>Enable in Chat workspace</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${tool.name}`}
                      onClick={() =>
                        setCustomTools((prev) =>
                          prev.filter((t) => t.id !== tool.id)
                        )
                      }
                      className="text-[var(--text-subtle)] hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <p className="text-xs font-semibold text-[var(--text-ink)]">
                  Add custom function schema
                </p>
                <input
                  type="text"
                  value={newToolName}
                  onChange={(e) => setNewToolName(e.target.value)}
                  placeholder="function_name"
                  className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
                />
                <input
                  type="text"
                  value={newToolDesc}
                  onChange={(e) => setNewToolDesc(e.target.value)}
                  placeholder="Short description"
                  className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-ink)]"
                />
                <textarea
                  rows={4}
                  value={newToolSchema}
                  onChange={(e) => setNewToolSchema(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 font-mono text-xs text-[var(--text-ink)]"
                />
                {schemaErr && (
                  <p className="text-xs text-red-600">{schemaErr}</p>
                )}
                <button
                  type="button"
                  onClick={handleAddFunctionTool}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-ink)] hover:bg-[var(--bg-elevated)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add function</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
                Remote MCP servers (Responses API)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Add any public HTTPS Model Context Protocol endpoint reachable by GroqCloud.
              </p>

              <div className="space-y-2">
                {mcpServers.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5"
                  >
                    <label className="flex min-w-0 items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={(e) =>
                          setMcpServers((prev) =>
                            prev.map((x) =>
                              x.id === s.id ? { ...x, enabled: e.target.checked } : x
                            )
                          )
                        }
                        className="accent-[var(--accent-primary)]"
                      />
                      <span className="min-w-0">
                        <span className="block font-mono font-semibold text-[var(--text-ink)]">
                          {s.serverLabel}
                        </span>
                        <span className="block truncate font-mono text-[var(--text-subtle)]">
                          {s.serverUrl}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove ${s.serverLabel}`}
                      onClick={() =>
                        setMcpServers((prev) => prev.filter((x) => x.id !== s.id))
                      }
                      className="text-[var(--text-subtle)] hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <input
                  type="text"
                  value={mcpLabel}
                  onChange={(e) => setMcpLabel(e.target.value)}
                  placeholder="server_label (e.g. docs_mcp)"
                  className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
                />
                <input
                  type="url"
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="https://your-mcp-server.example/mcp"
                  className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
                />
                <button
                  type="button"
                  onClick={handleAddMcp}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add MCP server</span>
                </button>
              </div>
            </>
          )}
        </section>

        {/* Right: Execution Runner & Trace */}
        <section className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-7">
          <div className="flex-1 space-y-3 overflow-y-auto">
            {trace.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
              >
                <p className="font-mono text-xs font-semibold text-[var(--text-ink)]">
                  {item.label}
                </p>
                <pre className="mt-1 overflow-x-auto font-mono text-xs text-[var(--text-muted)]">
                  {item.detail}
                </pre>
              </div>
            ))}

            {finalAnswer && (
              <div className="max-w-[72ch] pt-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  Assistant
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[16px] leading-[1.6] text-[var(--text-ink)]">
                  {finalAnswer}
                </p>
              </div>
            )}

            {trace.length === 0 && !finalAnswer && (
              <p className="py-10 text-[14px] text-[var(--text-subtle)]">
                Test multi-turn function execution or Remote MCP tool calls below. Built-in math &amp; clock helpers run locally on `/api/groq/tools/execute`.
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleRunAgent} className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
            <label htmlFor="agent-prompt-input" className="sr-only">
              Agent prompt
            </label>
            <textarea
              id="agent-prompt-input"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-[16px] leading-[1.6] text-[var(--text-ink)]"
            />
            <div className="flex justify-end">
              {!isConnected ? (
                <button
                  type="button"
                  onClick={openKeyModal}
                  className="inline-flex h-9 items-center rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white"
                >
                  Connect API key
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isRunning}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {isRunning && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isRunning ? "Running…" : "Run agent"}</span>
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
