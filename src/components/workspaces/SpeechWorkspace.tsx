"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Code2,
  Download,
  Loader2,
  Volume2,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { parseErrorResponse } from "@/lib/groq-client";
import { ORPHEUS_VOICES, isAudioTtsModel } from "@/lib/models";

const VOCAL_TAGS = ["[cheerful]", "[whisper]", "[serious]", "[excited]"];

export function SpeechWorkspace() {
  const { apiKey, isConnected, models, openKeyModal } = useApiKey();
  const { openCodeModal } = useWorkspace();

  const ttsModels = useMemo(() => {
    const live = models.filter((m) => isAudioTtsModel(m.id));
    return live.length > 0
      ? live
      : [
          { id: "canopylabs/orpheus-v1-english" },
          { id: "canopylabs/orpheus-arabic-saudi" },
        ];
  }, [models]);

  const [model, setModel] = useState("canopylabs/orpheus-v1-english");
  const isArabic = model.toLowerCase().includes("arabic");
  const availableVoices = isArabic
    ? ORPHEUS_VOICES.arabic
    : ORPHEUS_VOICES.english;

  const [voice, setVoice] = useState<string>(availableVoices[0].id);
  const activeVoice = availableVoices.some((v) => v.id === voice)
    ? voice
    : availableVoices[0].id;
  const [text, setText] = useState(
    "[cheerful] Welcome to Model Desk! Adjust the voice or insert expressive tags to synthesize natural WAV speech on Groq."
  );
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleSynthesize = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!apiKey) {
      openKeyModal();
      return;
    }
    if (!text.trim()) {
      setError("Enter text to synthesize.");
      return;
    }

    setError(null);
    setIsGenerating(true);

    try {
      const res = await fetch("/api/groq/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-groq-api-key": apiKey,
        },
        body: JSON.stringify({
          model,
          input: text.trim(),
          voice: activeVoice,
          response_format: "wav",
        }),
      });

      if (!res.ok) {
        const parsed = await parseErrorResponse(res);
        setError(parsed.message);
        return;
      }

      const blob = await res.blob();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Speech synthesis failed.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleViewCode = () => {
    openCodeModal({
      title: "Text to Speech",
      endpointPath: "/openai/v1/audio/speech",
      upstreamUrl: "https://api.groq.com/openai/v1/audio/speech",
      method: "POST",
      model,
      bodyType: "json",
      payload: {
        model,
        input: text.trim(),
        voice: activeVoice,
        response_format: "wav",
      },
      pythonMethod: "speech",
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-[var(--text-ink)]">
            Speech (Orpheus TTS)
          </span>
          <label htmlFor="tts-model-select" className="sr-only">
            TTS model
          </label>
          <select
            id="tts-model-select"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[13px] text-[var(--text-ink)]"
          >
            {ttsModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
              </option>
            ))}
          </select>

          <label htmlFor="tts-voice-select" className="sr-only">
            Voice
          </label>
          <select
            id="tts-voice-select"
            value={activeVoice}
            onChange={(e) => setVoice(e.target.value)}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)]"
          >
            {availableVoices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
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

      <div className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-6">
        <form
          onSubmit={handleSynthesize}
          className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex items-center justify-between">
            <label
              htmlFor="tts-script-input"
              className="text-[14px] font-semibold text-[var(--text-ink)]"
            >
              Script
            </label>
            <span className="font-mono text-xs text-[var(--text-subtle)]">
              {text.length} / 200 recommended chars · wav output
            </span>
          </div>

          <textarea
            id="tts-script-input"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-[16px] leading-[1.6] text-[var(--text-ink)]"
          />

          {!isArabic && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--text-subtle)]">
                Vocal tags:
              </span>
              {VOCAL_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setText((prev) => `${tag} ${prev}`)}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-ink)]"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {error.includes("requires terms acceptance") && (
                <div>
                  <a
                    href={`https://console.groq.com/playground?model=${encodeURIComponent(
                      model
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex rounded border border-current px-2.5 py-1 font-medium underline"
                  >
                    Accept model terms in Groq Console
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end">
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
                disabled={isGenerating}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
                <span>{isGenerating ? "Synthesizing…" : "Generate speech"}</span>
              </button>
            )}
          </div>
        </form>

        {audioUrl && (
          <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {model} · voice: {activeVoice} · wav
              </span>
              <a
                href={audioUrl}
                download={`orpheus-${activeVoice}.wav`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-2.5 text-xs font-medium text-[var(--text-ink)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download WAV</span>
              </a>
            </div>
            <audio controls src={audioUrl} className="w-full" />
          </section>
        )}
      </div>
    </div>
  );
}
