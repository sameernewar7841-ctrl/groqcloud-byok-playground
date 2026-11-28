import {
  ChatMessage,
  GroqModel,
  Hyperparameters,
  NormalizedRequestSpec,
  ToolDefinition,
} from "@/types/groq";
import { getModelCapabilities } from "./models";

export interface BuildChatRequestOptions {
  model: string;
  modelMeta?: GroqModel;
  systemPrompt: string;
  messages: ChatMessage[];
  draftPrompt?: string;
  draftImages?: string[];
  hyperparameters: Hyperparameters;
  customTools?: ToolDefinition[];
}

export interface NormalizedChatBuildResult {
  localRoute: "/api/groq/chat" | "/api/groq/responses";
  spec: NormalizedRequestSpec;
  schemaError: string | null;
  capabilityWarnings: string[];
}

export function validateJsonSchemaInput(rawSchema: string): {
  valid: boolean;
  parsed?: Record<string, unknown>;
  error: string | null;
} {
  if (!rawSchema.trim()) {
    return { valid: false, error: "Schema cannot be empty." };
  }
  try {
    const parsed = JSON.parse(rawSchema);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { valid: false, error: "JSON Schema root must be a JSON object." };
    }
    return { valid: true, parsed, error: null };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Invalid JSON syntax.",
    };
  }
}

export function serializeMessagesForGroq(
  systemPrompt: string,
  messages: ChatMessage[],
  draftPrompt?: string,
  draftImages?: string[],
  prefill?: { enabled: boolean; text: string },
  supportsVision?: boolean
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];

  if (systemPrompt.trim()) {
    out.push({ role: "system", content: systemPrompt.trim() });
  }

  for (const m of messages) {
    if (m.isError) continue;
    if (m.role === "system") continue;

    if (m.role === "user" && m.images && m.images.length > 0 && supportsVision) {
      out.push({
        role: "user",
        content: [
          ...(m.content ? [{ type: "text", text: m.content }] : []),
          ...m.images.map((url) => ({ type: "image_url", image_url: { url } })),
        ],
      });
      continue;
    }

    const entry: Record<string, unknown> = {
      role: m.role,
      content: m.content,
    };
    if (m.tool_calls && m.tool_calls.length > 0) entry.tool_calls = m.tool_calls;
    if (m.tool_call_id) entry.tool_call_id = m.tool_call_id;
    if (m.name) entry.name = m.name;
    out.push(entry);
  }

  const trimmedDraft = draftPrompt?.trim() || "";
  const hasDraftImages = Boolean(draftImages && draftImages.length > 0 && supportsVision);
  if (trimmedDraft || hasDraftImages) {
    if (hasDraftImages && draftImages) {
      out.push({
        role: "user",
        content: [
          ...(trimmedDraft ? [{ type: "text", text: trimmedDraft }] : []),
          ...draftImages.map((url) => ({ type: "image_url", image_url: { url } })),
        ],
      });
    } else {
      out.push({ role: "user", content: trimmedDraft });
    }
  }

  if (prefill?.enabled && prefill.text.trim()) {
    out.push({ role: "assistant", content: prefill.text.trim() });
  }

  return out;
}

export function buildNormalizedChatSpec(
  opts: BuildChatRequestOptions
): NormalizedChatBuildResult {
  const caps = getModelCapabilities(opts.model, opts.modelMeta);
  const warnings: string[] = [];
  let schemaError: string | null = null;

  const { hyperparameters } = opts;

  const formattedMessages = serializeMessagesForGroq(
    opts.systemPrompt,
    opts.messages,
    opts.draftPrompt,
    opts.draftImages,
    {
      enabled: hyperparameters.assistantPrefillEnabled,
      text: hyperparameters.assistantPrefill,
    },
    caps.supportsVision
  );

  // Fallback message if conversation is empty so exported code remains executable
  const messagesForPayload =
    formattedMessages.length > 0
      ? formattedMessages
      : [{ role: "user", content: "Hello!" }];

  const safeMaxTokens = Math.min(
    Math.max(1, Number(hyperparameters.maxTokens) || 1024),
    caps.maxOutputTokens
  );

  const isResponses = hyperparameters.apiMode === "responses";
  const upstreamUrl = isResponses
    ? "https://api.groq.com/openai/v1/responses"
    : "https://api.groq.com/openai/v1/chat/completions";
  const localRoute = isResponses ? "/api/groq/responses" : "/api/groq/chat";

  const payload: Record<string, unknown> = {
    model: opts.model,
    ...(isResponses ? { input: messagesForPayload } : { messages: messagesForPayload }),
    temperature: Number(hyperparameters.temperature),
    ...(isResponses
      ? { max_output_tokens: safeMaxTokens }
      : { max_completion_tokens: safeMaxTokens }),
    top_p: Number(hyperparameters.topP),
    stream: Boolean(hyperparameters.stream),
  };

  if (hyperparameters.stopSequences.length > 0 && !isResponses) {
    payload.stop = hyperparameters.stopSequences;
  }

  if (
    hyperparameters.seed !== undefined &&
    hyperparameters.seed !== null &&
    !Number.isNaN(hyperparameters.seed) &&
    !isResponses
  ) {
    payload.seed = Number(hyperparameters.seed);
  }

  if (caps.supportsServiceTier && hyperparameters.serviceTier !== "on_demand" && !isResponses) {
    payload.service_tier = hyperparameters.serviceTier;
  }

  if (caps.supportsReasoning) {
    const allowedEffort = caps.reasoningEfforts.includes(hyperparameters.reasoningEffort)
      ? hyperparameters.reasoningEffort
      : caps.reasoningEfforts[Math.min(1, caps.reasoningEfforts.length - 1)] || "medium";

    if (isResponses) {
      payload.reasoning = { effort: allowedEffort };
    } else {
      payload.reasoning_effort = allowedEffort;
      if (caps.supportsReasoningFormat) {
        payload.reasoning_format = hyperparameters.reasoningFormat;
      }
    }
  }

  // Structured Outputs / response_format (Chat) or text.format (Responses)
  const hasStructuredOutput = hyperparameters.structuredOutputMode !== "off";
  if (hasStructuredOutput) {
    if (hyperparameters.structuredOutputMode === "json_mode") {
      if (caps.supportsJsonMode) {
        if (isResponses) {
          payload.text = { format: { type: "json_object" } };
        } else {
          payload.response_format = { type: "json_object" };
        }
      } else {
        warnings.push(`${opts.model} does not support JSON mode.`);
      }
    } else if (hyperparameters.structuredOutputMode === "json_schema") {
      const schemaCheck = validateJsonSchemaInput(hyperparameters.jsonSchemaConfig.schema);
      if (!schemaCheck.valid || !schemaCheck.parsed) {
        schemaError = schemaCheck.error;
      } else if (caps.supportsJsonSchema) {
        const schemaName = hyperparameters.jsonSchemaConfig.name.trim() || "output_schema";
        if (isResponses) {
          payload.text = {
            format: {
              type: "json_schema",
              name: schemaName,
              strict: hyperparameters.jsonSchemaConfig.strict,
              schema: schemaCheck.parsed,
            },
          };
        } else {
          payload.response_format = {
            type: "json_schema",
            json_schema: {
              name: schemaName,
              strict: hyperparameters.jsonSchemaConfig.strict,
              schema: schemaCheck.parsed,
            },
          };
        }
      } else {
        warnings.push(`${opts.model} does not support strict json_schema; switch models or use JSON mode.`);
      }
    }
  }

  // Tools (Groq forbids combining tools with JSON mode in Chat Completions)
  const tools: unknown[] = [];
  if (hasStructuredOutput && !isResponses) {
    if (
      hyperparameters.browserSearchEnabled ||
      hyperparameters.codeInterpreterEnabled ||
      (opts.customTools && opts.customTools.length > 0)
    ) {
      warnings.push(
        "Tools cannot be combined with JSON mode / JSON Schema in Chat Completions; tools were excluded."
      );
    }
  } else {
    if (hyperparameters.browserSearchEnabled) {
      if (caps.supportsBuiltInTools) {
        tools.push({ type: "browser_search" });
      } else {
        warnings.push("Browser Search built-in tool requires an openai/gpt-oss model.");
      }
    }
    if (hyperparameters.codeInterpreterEnabled) {
      if (caps.supportsBuiltInTools) {
        tools.push({ type: "code_interpreter" });
      } else {
        warnings.push("Code Interpreter built-in tool requires an openai/gpt-oss model.");
      }
    }
    if (opts.customTools && opts.customTools.length > 0) {
      if (caps.supportsTools) {
        for (const tool of opts.customTools) {
          if (isResponses) {
            // Responses API requires top-level function name/description/parameters
            tools.push({
              type: "function",
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            });
          } else {
            tools.push({
              type: "function",
              function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
              },
            });
          }
        }
      } else {
        warnings.push(`${opts.model} does not support function tools.`);
      }
    }
  }

  if (tools.length > 0 && !isResponses) {
    payload.tools = tools;
    payload.tool_choice = "auto";
    if (!hyperparameters.parallelToolCalls) {
      payload.parallel_tool_calls = false;
    }
  } else if (tools.length > 0 && isResponses) {
    payload.tools = tools;
  }

  return {
    localRoute,
    spec: {
      title: isResponses ? "Responses API" : "Chat Completions",
      endpointPath: isResponses ? "/openai/v1/responses" : "/openai/v1/chat/completions",
      upstreamUrl,
      method: "POST",
      model: opts.model,
      bodyType: "json",
      payload,
      pythonMethod: isResponses ? "responses" : "chat",
    },
    schemaError,
    capabilityWarnings: warnings,
  };
}

function toPythonLiteral(value: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  const nextPad = "  ".repeat(indent + 1);
  if (value === null) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const items = value.map((item) => `${nextPad}${toPythonLiteral(item, indent + 1)}`);
    return `[\n${items.join(",\n")},\n${pad}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined
    );
    if (entries.length === 0) return "{}";
    const lines = entries.map(
      ([k, v]) => `${nextPad}${JSON.stringify(k)}: ${toPythonLiteral(v, indent + 1)}`
    );
    return `{\n${lines.join(",\n")},\n${pad}}`;
  }
  return "None";
}

function toPythonKwargs(payload: Record<string, unknown>, indent = 2): string {
  const pad = " ".repeat(indent);
  return Object.entries(payload)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${pad}${k}=${toPythonLiteral(v, indent / 2)}`)
    .join(",\n");
}

export function generateCurlCode(spec: NormalizedRequestSpec): string {
  if (spec.bodyType === "multipart" && spec.formFields) {
    const fieldFlags = Object.entries(spec.formFields)
      .map(([k, v]) => {
        if (k === "file") return `  -F file=@"${v}"`;
        return `  -F ${k}=${JSON.stringify(v)}`;
      })
      .join(" \\\n");
    return `curl -X POST "${spec.upstreamUrl}" \\\n  -H "Authorization: Bearer $GROQ_API_KEY" \\\n${fieldFlags}`;
  }

  const jsonBody = JSON.stringify(spec.payload ?? {}, null, 2);
  // Escape single quotes cleanly for shell single-quoted JSON body
  const shellSafeBody = jsonBody.replace(/'/g, `'"'"'`);
  if (spec.pythonMethod === "speech") {
    return `curl -X POST "${spec.upstreamUrl}" \\\n  -H "Authorization: Bearer $GROQ_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${shellSafeBody}' \\\n  --output speech.wav`;
  }

  return `curl -X POST "${spec.upstreamUrl}" \\\n  -H "Authorization: Bearer $GROQ_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${shellSafeBody}'`;
}

export function generatePythonCode(spec: NormalizedRequestSpec): string {
  if (spec.bodyType === "multipart" && spec.formFields) {
    const isTranslation = spec.pythonMethod === "translation";
    const fnCall = isTranslation
      ? "client.audio.translations.create"
      : "client.audio.transcriptions.create";
    const fileName = spec.formFields.file || "audio.mp3";
    const restFields = Object.entries(spec.formFields)
      .filter(([k]) => k !== "file")
      .map(([k, v]) => `    ${k}=${JSON.stringify(v)},`)
      .join("\n");

    return `import os
from groq import Groq

client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

with open(${JSON.stringify(fileName)}, "rb") as file:
  result = ${fnCall}(
    file=(${JSON.stringify(fileName)}, file.read()),
${restFields}
  )

print(result.text)`;
  }

  const payload = spec.payload ?? {};

  if (spec.pythonMethod === "speech") {
    return `import os
from groq import Groq

client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

response = client.audio.speech.create(
${toPythonKwargs(payload, 2)}
)

response.write_to_file("speech.wav")`;
  }

  if (spec.pythonMethod === "responses") {
    return `import os
import requests

response = requests.post(
  "${spec.upstreamUrl}",
  headers={
    "Authorization": f"Bearer {os.environ.get('GROQ_API_KEY', '')}",
    "Content-Type": "application/json",
  },
  json=${toPythonLiteral(payload, 1)},
  stream=${payload.stream ? "True" : "False"},
)
response.raise_for_status()
${
  payload.stream
    ? `for line in response.iter_lines():
  if line:
    print(line.decode("utf-8"))`
    : `print(response.json())`
}`;
  }

  const isStreaming = Boolean(payload.stream);
  return `import os
from groq import Groq

client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

completion = client.chat.completions.create(
${toPythonKwargs(payload, 2)}
)

${
  isStreaming
    ? `for chunk in completion:
  print(chunk.choices[0].delta.content or "", end="")`
    : `print(completion.choices[0].message.content)`
}`;
}

export function generateJavaScriptCode(spec: NormalizedRequestSpec): string {
  if (spec.bodyType === "multipart" && spec.formFields) {
    const isTranslation = spec.pythonMethod === "translation";
    const sdkFn = isTranslation
      ? "groq.audio.translations.create"
      : "groq.audio.transcriptions.create";
    const fileName = spec.formFields.file || "audio.mp3";
    const restFields = Object.entries(spec.formFields)
      .filter(([k]) => k !== "file")
      .map(([k, v]) => `    ${k}: ${JSON.stringify(v)},`)
      .join("\n");

    return `import fs from "node:fs";
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function main() {
  const result = await ${sdkFn}({
    file: fs.createReadStream(${JSON.stringify(fileName)}),
${restFields}
  });

  console.log(result.text);
}

main();`;
  }

  const payload = spec.payload ?? {};

  if (spec.pythonMethod === "speech") {
    return `import fs from "node:fs";
import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function main() {
  const wav = await groq.audio.speech.create(${JSON.stringify(payload, null, 2).replace(/\n/g, "\n  ")});
  const buffer = Buffer.from(await wav.arrayBuffer());
  await fs.promises.writeFile("speech.wav", buffer);
}

main();`;
  }

  if (spec.pythonMethod === "responses") {
    return `const response = await fetch("${spec.upstreamUrl}", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.GROQ_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${JSON.stringify(payload, null, 2)}),
});

if (!response.ok) {
  throw new Error(\`Groq API error: \${response.status}\`);
}

${
  payload.stream
    ? `const reader = response.body.getReader();
const decoder = new TextDecoder();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  process.stdout.write(decoder.decode(value));
}`
    : `const data = await response.json();
console.log(data);`
}`;
  }

  const isStreaming = Boolean(payload.stream);
  return `import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function main() {
  const completion = await groq.chat.completions.create(${JSON.stringify(payload, null, 2).replace(/\n/g, "\n  ")});

  ${
    isStreaming
      ? `for await (const chunk of completion) {
    process.stdout.write(chunk.choices[0]?.delta?.content || "");
  }`
      : `console.log(completion.choices[0]?.message?.content);`
  }
}

main();`;
}
