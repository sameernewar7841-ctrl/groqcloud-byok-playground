"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export interface Clouds2Config {
  enabled: boolean;
  speed: number;
  opacity: number;
  theme: "groq" | "azure" | "violet";
}

interface Clouds2BackgroundProps {
  config?: Partial<Clouds2Config>;
  className?: string;
}

// Generate seamless procedural noise DataTexture in memory (bypasses missing static asset dependencies)
function createSeamlessNoiseTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);

  // Perlin permutation table
  const p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = Math.floor(Math.random() * 256);
  for (let i = 0; i < 256; i++) p[256 + i] = p[i];

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (t: number, a: number, b: number) => a + t * (b - a);
  const grad = (hash: number, x: number, y: number) => {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  };

  const perlin = (x: number, y: number) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const a = p[X] + Y;
    const b = p[X + 1] + Y;
    return lerp(
      v,
      lerp(u, grad(p[a], xf, yf), grad(p[b], xf - 1, yf)),
      lerp(u, grad(p[a + 1], xf, yf - 1), grad(p[b + 1], xf - 1, yf - 1))
    );
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / 32;
      const ny = y / 32;

      // Sum 3 octaves for realistic cloud puff noise
      const n1 = perlin(nx, ny);
      const n2 = perlin(nx * 2, ny * 2) * 0.5;
      const n3 = perlin(nx * 4, ny * 4) * 0.25;
      const val = Math.min(255, Math.max(0, Math.floor(((n1 + n2 + n3 + 1) / 2) * 255)));

      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Vanta.js CLOUDS2 Raymarching Fragment Shader (Ref: https://www.vantajs.com/?effect=clouds2)
const fragmentShader = `
uniform vec2 iResolution;
uniform vec2 iMouse;
uniform float iTime;
uniform sampler2D iTex;
uniform float speed;
uniform vec3 skyColor;
uniform vec3 cloudColor;
uniform vec3 lightColor;

#define T texture2D(iTex, fract((s * p.zw + ceil(s * p.x)) / 200.0)).y / (s += s) * 4.0

void main() {
    vec2 coord = gl_FragCoord.xy;
    vec4 p, d = vec4(0.8, 0.0, coord / iResolution.y - 0.65);
    vec3 out1 = skyColor - d.w;
    float s, f, t = 200.0 + sin(dot(coord, coord));
    const float MAX_ITER = 75.0;
    for (float i = 1.0; i <= MAX_ITER; i += 1.0) {
      t -= 2.0; 
      if (t < 0.0) { break; }
      p = 0.05 * t * d;
      p.xz += iTime * 0.38 * speed;
      p.x += sin(iTime * 0.18 * speed) * 0.22;
      p.xy += (iMouse * 0.0006);
      s = 2.0;
      f = p.w + 1.0 - T - T - T - T;
      if (f < 0.0) {
        vec3 cloudColorShading = mix(lightColor, cloudColor, -f);
        out1 = mix(out1, cloudColorShading, -f * 0.38);
      }
    }
    gl_FragColor = vec4(out1, 1.0);
}
`;

const vertexShader = `
void main() {
  gl_Position = vec4(position, 1.0);
}
`;

export function Clouds2Background({ config, className = "" }: Clouds2BackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const uniformsRef = useRef<{ [uniform: string]: THREE.IUniform } | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  const isEnabled = config?.enabled ?? true;
  const speed = config?.speed ?? 1.0;
  const opacity = config?.opacity ?? 0.85;
  const theme = config?.theme ?? "groq";

  useEffect(() => {
    if (!isEnabled || !containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Palette setup based on selected theme
    let skyHex = 0x070b14; // Nocturnal space
    let cloudHex = 0x141f33; // Volumetric slate
    let lightHex = 0xf55036; // Groq Vermilion sunrise

    if (theme === "azure") {
      skyHex = 0x5ca6ca;
      cloudHex = 0x27436b;
      lightHex = 0xffffff;
    } else if (theme === "violet") {
      skyHex = 0x090814;
      cloudHex = 0x1d1633;
      lightHex = 0xa855f7;
    }

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.Camera();
    camera.position.z = 1;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(width, height);
      container.innerHTML = "";
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;
    } catch {
      return;
    }

    const noiseTexture = createSeamlessNoiseTexture(256);

    const uniforms: { [uniform: string]: THREE.IUniform } = {
      iTime: { value: 0 },
      iResolution: { value: new THREE.Vector2(width, height) },
      iMouse: { value: new THREE.Vector2(0, 0) },
      iTex: { value: noiseTexture },
      speed: { value: speed },
      skyColor: { value: new THREE.Color(skyHex) },
      cloudColor: { value: new THREE.Color(cloudHex) },
      lightColor: { value: new THREE.Color(lightHex) },
    };
    uniformsRef.current = uniforms;

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });

    const geometry = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const clock = new THREE.Clock();

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = -(e.clientY - rect.top - rect.height / 2);
      mouseRef.current.x = x;
      mouseRef.current.y = y;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      if (uniformsRef.current) {
        uniformsRef.current.iResolution.value.set(w, h);
      }
    };

    window.addEventListener("resize", handleResize);

    const animate = () => {
      if (!renderer || !scene) return;
      const elapsedTime = clock.getElapsedTime();
      if (uniformsRef.current) {
        uniformsRef.current.iTime.value = elapsedTime;
        // Smooth mouse lerp
        uniformsRef.current.iMouse.value.x +=
          (mouseRef.current.x - uniformsRef.current.iMouse.value.x) * 0.05;
        uniformsRef.current.iMouse.value.y +=
          (mouseRef.current.y - uniformsRef.current.iMouse.value.y) * 0.05;
      }
      renderer.render(scene, camera);
      animFrameIdRef.current = requestAnimationFrame(animate);
    };

    animFrameIdRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);
      if (rendererRef.current) {
        rendererRef.current.dispose();
      }
      noiseTexture.dispose();
      geometry.dispose();
      material.dispose();
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [isEnabled, theme, speed]);

  if (!isEnabled) return null;

  return (
    <div
      ref={containerRef}
      style={{ opacity }}
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-700 ${className}`}
      aria-hidden="true"
    />
  );
}
