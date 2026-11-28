import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Model Desk — Groq API Playground",
  description:
    "Focused BYOK playground for experimenting with Groq API models, structured outputs, reasoning parameters, multimodal audio/vision workflows, and reproducible SDK code.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-ink)] font-sans antialiased selection:bg-[var(--accent-soft)]">
        {children}
      </body>
    </html>
  );
}
