"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  FileAudio,
  Loader2,
  Mic,
  Square,
} from "lucide-react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { parseErrorResponse } from "@/lib/groq-client";
import { isAudioSttModel } from "@/lib/models";

type AudioTask = "transcription" | "translation";

export function TranscriptionWorkspace() {
  const { apiKey, isConnected, models, openKeyModal } = useApiKey();
  const { openCodeModal } = useWorkspace();

  const sttModels = useMemo(() => {
    const live = models.filter((m) => isAudioSttModel(m.id));
    return live.length > 0
      ? live
      : [
          { id: "whisper-large-v3-turbo" },
          { id: "whisper-large-v3" },
        ];
  }, [models]);

  const [task, setTask] = useState<AudioTask>("transcription");
  const [model, setModel] = useState("whisper-large-v3-turbo");
  const [responseFormat, setResponseFormat] = useState("verbose_json");
  const [language, setLanguage] = useState("");
  const [prompt, setPrompt] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [rawMetadata, setRawMetadata] = useState<{
    duration?: number;
    language?: string;
    segments?: Array<{ start: number; end: number; text: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Enforce Groq API constraint: whisper-large-v3-turbo does NOT support /translations
  const effectiveModel =
    task === "translation" && model.includes("turbo")
      ? "whisper-large-v3"
      : model;

  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const recordedFile = new File([blob], "recording.webm", {
          type: "audio/webm",
        });
        setAudioFile(recordedFile);
        setAudioUrl("");
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError("Microphone access denied or unavailable in this browser.");
    }
  };

  const handleRun = async () => {
    if (!apiKey) {
      openKeyModal();
      return;
    }
    if (!audioFile && !audioUrl.trim()) {
      setError("Upload/record an audio clip or paste an audio URL first.");
      return;
    }
    setError(null);
    setIsRunning(true);

    try {
      const formData = new FormData();
      if (audioFile) {
        formData.append("file", audioFile);
      } else if (audioUrl.trim()) {
        formData.append("url", audioUrl.trim());
      }
      formData.append("model", effectiveModel);
      formData.append("response_format", responseFormat);
      if (task === "transcription" && language.trim()) {
        formData.append("language", language.trim());
      }
      if (prompt.trim()) {
        formData.append("prompt", prompt.trim());
      }
      if (responseFormat === "verbose_json") {
        formData.append("timestamp_granularities[]", "segment");
      }

      const route =
        task === "translation"
          ? "/api/groq/audio/translations"
          : "/api/groq/audio/transcriptions";

      const res = await fetch(route, {
        method: "POST",
        headers: { "x-groq-api-key": apiKey },
        body: formData,
      });

      if (!res.ok) {
        const parsed = await parseErrorResponse(res);
        setError(parsed.message);
        return;
      }

      const data = await res.json();
      const textVal =
        typeof data?.text === "string"
          ? data.text.trim() || "(No speech detected in audio)"
          : JSON.stringify(data, null, 2);
      setTranscript(textVal);
      setRawMetadata({
        duration: data?.duration,
        language: data?.language,
        segments: Array.isArray(data?.segments) ? data.segments : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio request failed.");
    } finally {
      setIsRunning(false);
    }
  };

  const handleViewCode = () => {
    const isTranslation = task === "translation";
    openCodeModal({
      title: isTranslation ? "Audio Translation" : "Audio Transcription",
      endpointPath: isTranslation
        ? "/openai/v1/audio/translations"
        : "/openai/v1/audio/transcriptions",
      upstreamUrl: isTranslation
        ? "https://api.groq.com/openai/v1/audio/translations"
        : "https://api.groq.com/openai/v1/audio/transcriptions",
      method: "POST",
      model: effectiveModel,
      bodyType: "multipart",
      formFields: {
        file: audioFile?.name || "audio.mp3",
        model: effectiveModel,
        response_format: responseFormat,
        ...(task === "transcription" && language.trim()
          ? { language: language.trim() }
          : {}),
        ...(prompt.trim() ? { prompt: prompt.trim() } : {}),
      },
      pythonMethod: isTranslation ? "translation" : "transcription",
    });
  };

  const copyTranscript = async () => {
    if (!transcript) return;
    await navigator.clipboard.writeText(transcript);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const downloadText = () => {
    if (!transcript) return;
    const ext = responseFormat === "srt" || responseFormat === "vtt" ? responseFormat : "txt";
    const blob = new Blob([transcript], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transcript.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
            {(
              [
                { id: "transcription", label: "Transcribe" },
                { id: "translation", label: "Translate to English" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTask(item.id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[14px] font-medium ${
                  task === item.id
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label htmlFor="stt-model-select" className="sr-only">
            Whisper model
          </label>
          <select
            id="stt-model-select"
            value={effectiveModel}
            onChange={(e) => setModel(e.target.value)}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[13px] text-[var(--text-ink)]"
          >
            {sttModels.map((m) => (
              <option
                key={m.id}
                value={m.id}
                disabled={task === "translation" && m.id.includes("turbo")}
              >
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

      {/* Main Content */}
      <div className="mx-auto grid w-full max-w-5xl gap-5 p-4 sm:p-6 lg:grid-cols-2">
        {/* Audio Input Panel */}
        <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
              Audio input
            </h2>
            {task === "translation" && (
              <span className="font-mono text-xs text-[var(--text-subtle)]">
                Uses whisper-large-v3
              </span>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/mp4,video/webm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setAudioFile(f);
                setAudioUrl("");
                setError(null);
              }
              e.target.value = "";
            }}
            className="hidden"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-[14px] text-[var(--text-ink)] hover:border-[var(--accent-primary)]"
            >
              <FileAudio className="h-4 w-4 text-[var(--accent-primary)]" />
              <span className="truncate">
                {audioFile ? audioFile.name : "Upload audio file (<= 25 MB)"}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleRecording}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-[14px] font-medium ${
                isRecording
                  ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-ink)]"
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop mic</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Record</span>
                </>
              )}
            </button>
          </div>

          <div>
            <label
              htmlFor="stt-url-input"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Or remote audio URL
            </label>
            <input
              id="stt-url-input"
              type="url"
              value={audioUrl}
              onChange={(e) => {
                setAudioUrl(e.target.value);
                if (e.target.value.trim()) setAudioFile(null);
              }}
              placeholder="https://example.com/sample.mp3"
              className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-[var(--text-ink)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stt-format-select"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Response format
              </label>
              <select
                id="stt-format-select"
                value={responseFormat}
                onChange={(e) => setResponseFormat(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)]"
              >
                <option value="verbose_json">verbose_json</option>
                <option value="json">json</option>
                <option value="text">text</option>
              </select>
            </div>

            {task === "transcription" && (
              <div>
                <label
                  htmlFor="stt-lang-input"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Language (ISO-639-1, optional)
                </label>
                <input
                  id="stt-lang-input"
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="en, es, fr..."
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-ink)]"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="stt-prompt-input"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Prompt / glossary hint (optional)
            </label>
            <input
              id="stt-prompt-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Spellings, proper nouns, or context"
              className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-[14px] text-[var(--text-ink)]"
            />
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

          <div className="pt-1">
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
                type="button"
                disabled={isRunning}
                onClick={handleRun}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-[14px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {isRunning && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isRunning
                    ? "Processing…"
                    : task === "translation"
                    ? "Translate to English"
                    : "Transcribe audio"}
                </span>
              </button>
            )}
          </div>
        </section>

        {/* Transcript Output Panel */}
        <section className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <h2 className="text-[14px] font-semibold text-[var(--text-ink)]">
              Transcript result
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={copyTranscript}
                disabled={!transcript}
                className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] px-2 text-xs text-[var(--text-muted)] disabled:opacity-40"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={downloadText}
                disabled={!transcript}
                className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] px-2 text-xs text-[var(--text-muted)] disabled:opacity-40"
              >
                <Download className="h-3 w-3" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto">
            {transcript ? (
              <div className="space-y-4">
                <p className="whitespace-pre-wrap text-[16px] leading-[1.6] text-[var(--text-ink)]">
                  {transcript}
                </p>

                {rawMetadata && (
                  <p className="font-mono text-xs text-[var(--text-subtle)]">
                    {[
                      effectiveModel,
                      rawMetadata.language
                        ? `detected: ${rawMetadata.language}`
                        : null,
                      rawMetadata.duration !== undefined
                        ? `duration: ${rawMetadata.duration.toFixed(2)}s`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}

                {rawMetadata?.segments && rawMetadata.segments.length > 0 && (
                  <details className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5">
                    <summary className="cursor-pointer font-mono text-xs text-[var(--text-muted)]">
                      Segments ({rawMetadata.segments.length})
                    </summary>
                    <div className="mt-2 space-y-1.5 font-mono text-xs text-[var(--text-muted)]">
                      {rawMetadata.segments.map((seg, i) => (
                        <div key={i} className="flex gap-2">
                          <span className="shrink-0 text-[var(--text-subtle)]">
                            [{seg.start.toFixed(1)}s–{seg.end.toFixed(1)}s]
                          </span>
                          <span>{seg.text}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ) : (
              <p className="py-10 text-[14px] text-[var(--text-subtle)]">
                Upload or record audio to inspect verbatim text, language detection, and segment timestamps.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
