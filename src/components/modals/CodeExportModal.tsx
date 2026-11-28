"use client";

import React, { useState } from "react";
import { useApiKey } from "@/context/ApiKeyContext";
import { useWorkspace } from "@/context/WorkspaceContext";
import { Copy, Check, X, Code2, Terminal, Layers } from "lucide-react";

export function CodeExportModal() {
  const { apiKey, activeModel } = useApiKey();
  const { isCodeModalOpen, setIsCodeModalOpen, systemPrompt, hyperparameters } = useWorkspace();
  const [activeLang, setActiveLang] = useState<"curl" | "typescript" | "vercel-ai">("curl");
  const [copied, setCopied] = useState<boolean>(false);

  if (!isCodeModalOpen) return null;

  const keyToDisplay = apiKey || "$GROQ_API_KEY";

  // Build response_format snippet
  let responseFormatSnippet = "";
  if (hyperparameters.structuredOutputMode === "json_mode") {
    responseFormatSnippet = `,\n    "response_format": { "type": "json_object" }`;
  } else if (hyperparameters.structuredOutputMode === "json_schema") {
    responseFormatSnippet = `,\n    "response_format": {\n      "type": "json_schema",\n      "json_schema": {\n        "name": "${hyperparameters.jsonSchemaConfig.name}",\n        "schema": ${hyperparameters.jsonSchemaConfig.schema.trim()},\n        "strict": ${hyperparameters.jsonSchemaConfig.strict}\n      }\n    }`;
  }

  const getCurlCode = () => {
    const endpoint = hyperparameters.apiMode === "responses" ? "responses" : "chat/completions";
    return `curl -X POST "https://api.groq.com/openai/v1/${endpoint}" \\
  -H "Authorization: Bearer ${keyToDisplay}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${activeModel}",
    "messages": [
      {
        "role": "system",
        "content": ${JSON.stringify(systemPrompt)}
      },
      {
        "role": "user",
        "content": "Explain low-latency tensor streaming on Groq LPUs."
      }${
        hyperparameters.assistantPrefillEnabled && hyperparameters.assistantPrefill
          ? `,\n      {\n        "role": "assistant",\n        "content": ${JSON.stringify(hyperparameters.assistantPrefill)}\n      }`
          : ""
      }
    ],
    "temperature": ${hyperparameters.temperature},
    "max_completion_tokens": ${hyperparameters.maxTokens},
    "top_p": ${hyperparameters.topP},
    "reasoning_effort": "${hyperparameters.reasoningEffort}",
    "stream": ${hyperparameters.stream}${responseFormatSnippet}${
      hyperparameters.stopSequences.length > 0
        ? `,\n    "stop": ${JSON.stringify(hyperparameters.stopSequences)}`
        : ""
    }
  }'`;
  };

  const getTypeScriptCode = () => `import Groq from "groq-sdk";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY || "${keyToDisplay}",
});

async function main() {
  const completion = await groq.chat.completions.create({
    model: "${activeModel}",
    messages: [
      {
        role: "system",
        content: ${JSON.stringify(systemPrompt)},
      },
      {
        role: "user",
        content: "Explain low-latency tensor streaming on Groq LPUs.",
      },${
        hyperparameters.assistantPrefillEnabled && hyperparameters.assistantPrefill
          ? `\n      {\n        role: "assistant",\n        content: ${JSON.stringify(hyperparameters.assistantPrefill)},\n      },`
          : ""
      }
    ],
    temperature: ${hyperparameters.temperature},
    max_completion_tokens: ${hyperparameters.maxTokens},
    top_p: ${hyperparameters.topP},
    stream: ${hyperparameters.stream ? "true" : "false"},${
      hyperparameters.stopSequences.length > 0
        ? `\n    stop: ${JSON.stringify(hyperparameters.stopSequences)},`
        : ""
    }${
      hyperparameters.structuredOutputMode === "json_mode"
        ? `\n    response_format: { type: "json_object" },`
        : hyperparameters.structuredOutputMode === "json_schema"
        ? `\n    response_format: {\n      type: "json_schema",\n      json_schema: {\n        name: "${hyperparameters.jsonSchemaConfig.name}",\n        schema: ${hyperparameters.jsonSchemaConfig.schema.trim()},\n        strict: ${hyperparameters.jsonSchemaConfig.strict},\n      },\n    },`
        : ""
    }
  });

  ${
    hyperparameters.stream
      ? `for await (const chunk of completion) {
    process.stdout.write(chunk.choices[0]?.delta?.content || "");
  }`
      : `console.log(completion.choices[0]?.message?.content);`
  }
}

main();`;

  const getVercelAiSdkCode = () => `import { createGroq } from "@ai-sdk/groq";
import { streamText } from "ai";

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY || "${keyToDisplay}",
});

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: groq("${activeModel}"),
    system: ${JSON.stringify(systemPrompt)},
    messages,
    temperature: ${hyperparameters.temperature},
    maxOutputTokens: ${hyperparameters.maxTokens},
    topP: ${hyperparameters.topP},
  });

  return result.toDataStreamResponse();
}`;

  const getActiveCode = () => {
    switch (activeLang) {
      case "curl":
        return getCurlCode();
      case "typescript":
        return getTypeScriptCode();
      case "vercel-ai":
        return getVercelAiSdkCode();
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getActiveCode());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="w-full max-w-2xl bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        role="dialog"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#F55036]" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              API Request Code Exporter
            </h2>
          </div>
          <button
            onClick={() => setIsCodeModalOpen(false)}
            className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Tabs & Copy Button */}
        <div className="px-5 py-2.5 bg-zinc-50 dark:bg-zinc-950/50 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-1">
            {[
              { id: "curl", label: "cURL" },
              { id: "typescript", label: "TypeScript (groq-sdk)" },
              { id: "vercel-ai", label: "Vercel AI SDK (@ai-sdk/groq)" },
            ].map((lang) => (
              <button
                key={lang.id}
                onClick={() => setActiveLang(lang.id as typeof activeLang)}
                className={`px-3 py-1 text-xs rounded-md font-mono transition-colors ${
                  activeLang === lang.id
                    ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-mono font-medium text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded border border-zinc-200 dark:border-zinc-700 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        {/* Code View */}
        <div className="p-5 overflow-auto bg-zinc-950 text-zinc-100 font-mono text-xs leading-relaxed select-text max-h-[460px]">
          <pre>{getActiveCode()}</pre>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950/40">
          <span>Targeting Model: <code className="text-zinc-800 dark:text-zinc-200 font-semibold">{activeModel}</code></span>
          <button
            onClick={() => setIsCodeModalOpen(false)}
            className="px-3 py-1 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
