"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { GroqModel } from "@/types/groq";
import { DEFAULT_GROQ_MODELS, isChatModel } from "@/lib/default-models";

export type StorageType = "localStorage" | "sessionStorage";

interface ApiKeyContextType {
  apiKey: string;
  storageType: StorageType;
  isValidated: boolean | null;
  isValidating: boolean;
  validationError: string | null;
  models: GroqModel[];
  activeModel: string;
  isKeyModalOpen: boolean;
  setActiveModel: (model: string) => void;
  setIsKeyModalOpen: (open: boolean) => void;
  saveApiKey: (key: string, storage: StorageType) => Promise<boolean>;
  clearApiKey: () => void;
  refreshModels: () => Promise<void>;
}

const ApiKeyContext = createContext<ApiKeyContextType | undefined>(undefined);

const STORAGE_KEY = "groq_byok_api_key";
const STORAGE_TYPE_KEY = "groq_byok_storage_type";

export function ApiKeyProvider({ children }: { children: React.ReactNode }) {
  const [apiKey, setApiKey] = useState<string>("");
  const [storageType, setStorageType] = useState<StorageType>("localStorage");
  const [isValidated, setIsValidated] = useState<boolean | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [models, setModels] = useState<GroqModel[]>(DEFAULT_GROQ_MODELS);
  const [activeModel, setActiveModel] = useState<string>("openai/gpt-oss-20b");
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(false);

  const validateAndFetchModels = useCallback(async (keyToTest: string): Promise<boolean> => {
    if (!keyToTest || keyToTest.trim() === "") {
      setIsValidated(null);
      setValidationError(null);
      setModels(DEFAULT_GROQ_MODELS);
      return false;
    }

    setIsValidating(true);
    setValidationError(null);

    try {
      const res = await fetch("/api/groq/models", {
        headers: {
          "x-groq-api-key": keyToTest.trim(),
        },
      });

      const data = await res.json();

      if (!res.ok) {
        setIsValidated(false);
        setValidationError(data.error || `Error ${res.status}: Verification failed`);
        return false;
      }

      if (data.models && Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
        // Automatically ensure activeModel is an accessible chat model from live models
        setActiveModel((currentActive) => {
          const isCurrentValid = data.models.some((m: GroqModel) => m.id === currentActive && isChatModel(m.id));
          if (isCurrentValid) return currentActive;
          const firstChat = data.models.find((m: GroqModel) => isChatModel(m.id));
          return firstChat ? firstChat.id : data.models[0].id;
        });
      }
      setIsValidated(true);
      setValidationError(null);
      return true;
    } catch (err: unknown) {
      setIsValidated(false);
      setValidationError(err instanceof Error ? err.message : "Failed to connect to verification route");
      return false;
    } finally {
      setIsValidating(false);
    }
  }, []);

  // On mount, load key from storage
  useEffect(() => {
    let savedKey = "";
    let preferredStorage: StorageType = "localStorage";

    if (typeof window !== "undefined") {
      const storedType = localStorage.getItem(STORAGE_TYPE_KEY) as StorageType | null;
      if (storedType === "sessionStorage") {
        preferredStorage = "sessionStorage";
        savedKey = sessionStorage.getItem(STORAGE_KEY) || "";
      } else {
        savedKey = localStorage.getItem(STORAGE_KEY) || "";
      }

      setStorageType(preferredStorage);

      if (savedKey) {
        setApiKey(savedKey);
        validateAndFetchModels(savedKey);
      }
    }
  }, [validateAndFetchModels]);

  const saveApiKey = async (newKey: string, newStorage: StorageType): Promise<boolean> => {
    const trimmed = newKey.trim();
    if (!trimmed) {
      clearApiKey();
      return false;
    }

    const isValid = await validateAndFetchModels(trimmed);

    // Save regardless of validation response so user can edit if they want, but update status
    if (typeof window !== "undefined") {
      if (newStorage === "localStorage") {
        sessionStorage.removeItem(STORAGE_KEY);
        localStorage.setItem(STORAGE_KEY, trimmed);
        localStorage.setItem(STORAGE_TYPE_KEY, "localStorage");
      } else {
        localStorage.removeItem(STORAGE_KEY);
        sessionStorage.setItem(STORAGE_KEY, trimmed);
        localStorage.setItem(STORAGE_TYPE_KEY, "sessionStorage");
      }
    }

    setApiKey(trimmed);
    setStorageType(newStorage);
    return isValid;
  };

  const clearApiKey = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(STORAGE_TYPE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
    }
    setApiKey("");
    setIsValidated(null);
    setValidationError(null);
    setModels(DEFAULT_GROQ_MODELS);
  };

  const refreshModels = async () => {
    if (apiKey) {
      await validateAndFetchModels(apiKey);
    }
  };

  return (
    <ApiKeyContext.Provider
      value={{
        apiKey,
        storageType,
        isValidated,
        isValidating,
        validationError,
        models,
        activeModel,
        isKeyModalOpen,
        setActiveModel,
        setIsKeyModalOpen,
        saveApiKey,
        clearApiKey,
        refreshModels,
      }}
    >
      {children}
    </ApiKeyContext.Provider>
  );
}

export function useApiKey() {
  const context = useContext(ApiKeyContext);
  if (!context) {
    throw new Error("useApiKey must be used within an ApiKeyProvider");
  }
  return context;
}
