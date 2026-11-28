"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  FALLBACK_GROQ_MODELS,
  pickPreferredChatModel,
} from "@/lib/models";
import { GroqModel, StorageType } from "@/types/groq";

const SAVED_KEY_STORAGE = "model_desk_groq_api_key";
const SAVED_REMEMBER_STORAGE = "model_desk_remember_key";
const SAVED_MODEL_STORAGE = "model_desk_selected_model";
const LEGACY_KEYS = ["groq_api_key", "groq_storage_type"];

interface ConnectResult {
  ok: boolean;
  error?: string;
}

interface ApiKeyContextType {
  apiKey: string | null;
  storageType: StorageType;
  isConnected: boolean;
  models: GroqModel[];
  modelSource: "live" | "fallback";
  selectedModel: string;
  setSelectedModel: (modelId: string) => void;
  isValidating: boolean;
  validationError: string | null;
  clearValidationError: () => void;
  isKeyModalOpen: boolean;
  openKeyModal: () => void;
  closeKeyModal: () => void;
  validateAndConnect: (
    candidateKey: string,
    rememberInBrowser: boolean
  ) => Promise<ConnectResult>;
  disconnect: () => void;
  refreshModels: () => Promise<void>;
  registerComposerFocus: (fn: () => void) => void;
  focusComposer: () => void;
}

const ApiKeyContext = createContext<ApiKeyContextType | undefined>(undefined);

function clearStoredSecrets() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SAVED_KEY_STORAGE);
    window.localStorage.removeItem(SAVED_REMEMBER_STORAGE);
    window.sessionStorage.removeItem(SAVED_KEY_STORAGE);
    for (const legacy of LEGACY_KEYS) {
      window.localStorage.removeItem(legacy);
      window.sessionStorage.removeItem(legacy);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export function ApiKeyProvider({ children }: { children: React.ReactNode }) {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [storageType, setStorageType] = useState<StorageType>("memory");
  const [models, setModels] = useState<GroqModel[]>(FALLBACK_GROQ_MODELS);
  const [modelSource, setModelSource] = useState<"live" | "fallback">("fallback");
  const [selectedModel, setSelectedModelState] = useState<string>(
    "openai/gpt-oss-20b"
  );
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const composerFocusRef = useRef<(() => void) | null>(null);
  const wasModalOpenRef = useRef(false);

  const registerComposerFocus = useCallback((fn: () => void) => {
    composerFocusRef.current = fn;
  }, []);

  const focusComposer = useCallback(() => {
    composerFocusRef.current?.();
  }, []);

  useEffect(() => {
    if (wasModalOpenRef.current && !isKeyModalOpen) {
      composerFocusRef.current?.();
    }
    wasModalOpenRef.current = isKeyModalOpen;
  }, [isKeyModalOpen]);

  const setSelectedModel = useCallback((modelId: string) => {
    setSelectedModelState(modelId);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SAVED_MODEL_STORAGE, modelId);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const fetchLiveModels = useCallback(
    async (
      keyToUse: string
    ): Promise<{ ok: boolean; models?: GroqModel[]; error?: string }> => {
      try {
        const res = await fetch("/api/groq/models", {
          method: "GET",
          headers: { "x-groq-api-key": keyToUse },
          cache: "no-store",
        });

        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error:
              data?.error ||
              (res.status === 401
                ? "Invalid Groq API key. Please check the key and try again."
                : `Validation failed (HTTP ${res.status}).`),
          };
        }

        const list: GroqModel[] = Array.isArray(data?.models) ? data.models : [];
        if (list.length === 0) {
          return {
            ok: false,
            error: "Key authenticated, but no active models were returned.",
          };
        }

        return { ok: true, models: list };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Network error while contacting Groq API.",
        };
      }
    },
    []
  );

  const validateAndConnect = useCallback(
    async (
      candidateKey: string,
      rememberInBrowser: boolean
    ): Promise<ConnectResult> => {
      const trimmed = candidateKey.trim();
      if (!trimmed) {
        const msg = "Paste your Groq API key first.";
        setValidationError(msg);
        return { ok: false, error: msg };
      }

      setIsValidating(true);
      setValidationError(null);

      const result = await fetchLiveModels(trimmed);

      setIsValidating(false);

      if (!result.ok || !result.models) {
        // Preserve any previously working key and never persist invalid keys
        setValidationError(result.error || "Unable to validate key.");
        return { ok: false, error: result.error };
      }

      setApiKey(trimmed);
      setModels(result.models);
      setModelSource("live");

      const nextStorage: StorageType = rememberInBrowser ? "localStorage" : "memory";
      setStorageType(nextStorage);

      if (typeof window !== "undefined") {
        if (rememberInBrowser) {
          try {
            window.localStorage.setItem(SAVED_KEY_STORAGE, trimmed);
            window.localStorage.setItem(SAVED_REMEMBER_STORAGE, "true");
          } catch {
            // Fall back to memory if quota/privacy blocks storage
            setStorageType("memory");
          }
        } else {
          clearStoredSecrets();
        }
      }

      // Ensure active model exists in returned live catalog
      setSelectedModelState((prev) => {
        if (result.models?.some((m) => m.id === prev)) return prev;
        return pickPreferredChatModel(result.models || []);
      });

      setIsKeyModalOpen(false);
      focusComposer();
      return { ok: true };
    },
    [fetchLiveModels, focusComposer]
  );

  const disconnect = useCallback(() => {
    clearStoredSecrets();
    setApiKey(null);
    setStorageType("memory");
    setModels(FALLBACK_GROQ_MODELS);
    setModelSource("fallback");
    setValidationError(null);
    setSelectedModelState((prev) =>
      FALLBACK_GROQ_MODELS.some((m) => m.id === prev)
        ? prev
        : "openai/gpt-oss-20b"
    );
  }, []);

  const refreshModels = useCallback(async () => {
    if (!apiKey) return;
    setIsValidating(true);
    const result = await fetchLiveModels(apiKey);
    setIsValidating(false);
    if (result.ok && result.models) {
      setModels(result.models);
      setModelSource("live");
    } else if (result.error) {
      setValidationError(result.error);
    }
  }, [apiKey, fetchLiveModels]);

  // Restore saved model preference and optional explicitly-remembered key on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const savedModel = window.localStorage.getItem(SAVED_MODEL_STORAGE);
        if (savedModel && !cancelled) {
          setSelectedModelState(savedModel);
        }

        const remembered = window.localStorage.getItem(SAVED_REMEMBER_STORAGE);
        const savedKey = window.localStorage.getItem(SAVED_KEY_STORAGE);
        if (remembered === "true" && savedKey && !cancelled) {
          await validateAndConnect(savedKey, true);
        }
      } catch {
        // Ignore storage access restrictions
      }
    };

    const timer = window.setTimeout(() => {
      void restoreSession();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openKeyModal = useCallback(() => {
    setValidationError(null);
    setIsKeyModalOpen(true);
  }, []);

  const closeKeyModal = useCallback(() => {
    setValidationError(null);
    setIsKeyModalOpen(false);
    focusComposer();
  }, [focusComposer]);

  return (
    <ApiKeyContext.Provider
      value={{
        apiKey,
        storageType,
        isConnected: Boolean(apiKey),
        models,
        modelSource,
        selectedModel,
        setSelectedModel,
        isValidating,
        validationError,
        clearValidationError: () => setValidationError(null),
        isKeyModalOpen,
        openKeyModal,
        closeKeyModal,
        validateAndConnect,
        disconnect,
        refreshModels,
        registerComposerFocus,
        focusComposer,
      }}
    >
      {children}
    </ApiKeyContext.Provider>
  );
}

export function useApiKey() {
  const ctx = useContext(ApiKeyContext);
  if (!ctx) {
    throw new Error("useApiKey must be used inside ApiKeyProvider");
  }
  return ctx;
}
