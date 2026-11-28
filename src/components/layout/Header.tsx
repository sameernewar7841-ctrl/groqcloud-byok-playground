"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, KeyRound, Moon, Sun } from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useTheme } from "@/context/ThemeContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { WorkspaceId } from "@/types/groq";

const WORKSPACES: { id: WorkspaceId; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "vision", label: "Vision" },
  { id: "transcription", label: "Transcription" },
  { id: "speech", label: "Speech" },
  { id: "agents", label: "Agents & MCP" },
  { id: "safety", label: "Safety" },
  { id: "batch", label: "Batch & Flex" },
];

function maskApiKey(key: string): string {
  if (key.length <= 10) return "••••••••";
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

export function Header() {
  const { activeWorkspace, setActiveWorkspace } = useWorkspace();
  const { apiKey, isConnected, storageType, openKeyModal, disconnect } =
    useApiKey();
  const { theme, toggleTheme } = useTheme();

  const [isKeyMenuOpen, setIsKeyMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsKeyMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsKeyMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="flex h-13 items-center justify-between gap-3 px-3 sm:px-5">
        {/* Brand + Mobile Workspace Select */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-[15px] font-semibold tracking-tight text-[var(--text-ink)]">
              Model Desk
            </span>
            <span className="hidden text-xs font-medium text-[var(--text-subtle)] sm:inline">
              Groq API
            </span>
          </div>

          {/* Mobile / compact switcher */}
          <div className="min-w-0 md:hidden">
            <label htmlFor="mobile-workspace-select" className="sr-only">
              Workspace
            </label>
            <select
              id="mobile-workspace-select"
              value={activeWorkspace}
              onChange={(e) =>
                setActiveWorkspace(e.target.value as WorkspaceId)
              }
              className="h-8 max-w-[116px] truncate rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-[14px] font-medium text-[var(--text-ink)]"
            >
              {WORKSPACES.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop Workspace Switcher */}
        <nav
          aria-label="Workspaces"
          className="hidden md:flex items-center gap-1 overflow-x-auto"
        >
          {WORKSPACES.map((ws) => {
            const active = activeWorkspace === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => setActiveWorkspace(ws.id)}
                aria-current={active ? "page" : undefined}
                className={`relative whitespace-nowrap rounded-md px-2.5 py-1.5 text-[14px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-ink)]"
                }`}
              >
                {ws.label}
              </button>
            );
          })}
        </nav>

        {/* API Key Control + Theme Toggle */}
        <div className="flex shrink-0 items-center gap-2">
          {!isConnected ? (
            <button
              type="button"
              onClick={openKeyModal}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] font-medium text-[var(--text-ink)] hover:border-[var(--border-strong)]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>API key</span>
            </button>
          ) : (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsKeyMenuOpen((o) => !o)}
                aria-expanded={isKeyMenuOpen}
                aria-haspopup="menu"
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)] hover:border-[var(--border-strong)]"
              >
                <span
                  className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
                  aria-hidden="true"
                />
                <span className="font-mono text-xs">
                  {apiKey ? maskApiKey(apiKey) : "Connected"}
                </span>
                <span className="hidden text-[11px] text-[var(--text-subtle)] sm:inline">
                  · {storageType === "localStorage" ? "Saved" : "Memory"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>

              {isKeyMenuOpen && (
                <div
                  role="menu"
                  aria-label="API key actions"
                  className="absolute right-0 mt-1.5 w-48 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1 shadow-lg z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsKeyMenuOpen(false);
                      openKeyModal();
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[14px] text-[var(--text-ink)] hover:bg-[var(--bg-elevated)]"
                  >
                    <span>Replace key…</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsKeyMenuOpen(false);
                      disconnect();
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[14px] text-red-700 dark:text-red-400 hover:bg-[var(--bg-elevated)]"
                  >
                    <span>Disconnect</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "light" ? "Switch to dark theme" : "Switch to light theme"
            }
            title={
              theme === "light" ? "Switch to dark theme" : "Switch to light theme"
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-ink)]"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
