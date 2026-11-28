"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type CloudsTheme = "groq" | "azure" | "violet";

interface AmbientEffectsContextType {
  cloudsEnabled: boolean;
  setCloudsEnabled: (enabled: boolean) => void;
  toggleClouds: () => void;
  cloudsTheme: CloudsTheme;
  setCloudsTheme: (theme: CloudsTheme) => void;
  cloudsSpeed: number;
  setCloudsSpeed: (speed: number) => void;
  cloudsOpacity: number;
  setCloudsOpacity: (opacity: number) => void;
  noiseEnabled: boolean;
  setNoiseEnabled: (enabled: boolean) => void;
}

const AmbientEffectsContext = createContext<AmbientEffectsContextType | undefined>(undefined);

export function AmbientEffectsProvider({ children }: { children: React.ReactNode }) {
  const [cloudsEnabled, setCloudsEnabledState] = useState<boolean>(true);
  const [cloudsTheme, setCloudsThemeState] = useState<CloudsTheme>("groq");
  const [cloudsSpeed, setCloudsSpeedState] = useState<number>(1.0);
  const [cloudsOpacity, setCloudsOpacityState] = useState<number>(0.55);
  const [noiseEnabled, setNoiseEnabledState] = useState<boolean>(true);

  // Load user preferences from localStorage on mount
  useEffect(() => {
    try {
      const storedClouds = localStorage.getItem("groq_ambient_clouds_enabled");
      if (storedClouds !== null) {
        setCloudsEnabledState(storedClouds === "true");
      }
      const storedTheme = localStorage.getItem("groq_ambient_clouds_theme") as CloudsTheme | null;
      if (storedTheme && ["groq", "azure", "violet"].includes(storedTheme)) {
        setCloudsThemeState(storedTheme);
      }
      const storedOpacity = localStorage.getItem("groq_ambient_clouds_opacity");
      if (storedOpacity) {
        setCloudsOpacityState(parseFloat(storedOpacity));
      }
    } catch {
      // Fallback to default
    }
  }, []);

  const setCloudsEnabled = (enabled: boolean) => {
    setCloudsEnabledState(enabled);
    try {
      localStorage.setItem("groq_ambient_clouds_enabled", String(enabled));
    } catch {}
  };

  const toggleClouds = () => {
    setCloudsEnabled(!cloudsEnabled);
  };

  const setCloudsTheme = (theme: CloudsTheme) => {
    setCloudsThemeState(theme);
    try {
      localStorage.setItem("groq_ambient_clouds_theme", theme);
    } catch {}
  };

  const setCloudsSpeed = (speed: number) => {
    setCloudsSpeedState(speed);
  };

  const setCloudsOpacity = (opacity: number) => {
    setCloudsOpacityState(opacity);
    try {
      localStorage.setItem("groq_ambient_clouds_opacity", String(opacity));
    } catch {}
  };

  const setNoiseEnabled = (enabled: boolean) => {
    setNoiseEnabledState(enabled);
  };

  return (
    <AmbientEffectsContext.Provider
      value={{
        cloudsEnabled,
        setCloudsEnabled,
        toggleClouds,
        cloudsTheme,
        setCloudsTheme,
        cloudsSpeed,
        setCloudsSpeed,
        cloudsOpacity,
        setCloudsOpacity,
        noiseEnabled,
        setNoiseEnabled,
      }}
    >
      {children}
    </AmbientEffectsContext.Provider>
  );
}

export function useAmbientEffects() {
  const context = useContext(AmbientEffectsContext);
  if (!context) {
    throw new Error("useAmbientEffects must be used within an AmbientEffectsProvider");
  }
  return context;
}
