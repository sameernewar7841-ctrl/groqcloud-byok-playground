"use client";

import React from "react";

interface NoiseProps {
  opacity?: number;
  className?: string;
}

export function Noise({ opacity = 0.03, className = "" }: NoiseProps) {
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 overflow-hidden mix-blend-overlay ${className}`}
      style={{ opacity }}
      aria-hidden="true"
    >
      <svg className="h-full w-full opacity-100">
        <filter id="noiseFilter">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#noiseFilter)" />
      </svg>
    </div>
  );
}
