import { PresetExample } from "@/types/groq";

export const DEFAULT_JSON_SCHEMA = JSON.stringify(
  {
    type: "object",
    additionalProperties: false,
    properties: {
      topic: { type: "string" },
      key_points: {
        type: "array",
        items: { type: "string" },
      },
      confidence: {
        type: "string",
        enum: ["low", "medium", "high"],
      },
    },
    required: ["topic", "key_points", "confidence"],
  },
  null,
  2
);

export const PLAYGROUND_PRESETS: PresetExample[] = [
  {
    id: "reasoning-proof",
    workspace: "chat",
    title: "Step-by-step reasoning",
    summary: "Compare step-by-step chain-of-thought and final concise answer.",
    model: "openai/gpt-oss-20b",
    systemPrompt: "Explain your reasoning concisely, then summarize the final takeaway.",
    prompt:
      "A classroom study notes that cache hit rates dropped after deploying a new CDN rule. List the three highest-leverage diagnostic checks to run first and why.",
    recommendedSettings: {
      temperature: 0.4,
      reasoningEffort: "medium",
      structuredOutputMode: "off",
    },
  },
  {
    id: "structured-extraction",
    workspace: "chat",
    title: "Structured JSON schema extraction",
    summary: "Extract meeting action items matching a strict JSON schema.",
    model: "qwen/qwen3.8-27b",
    systemPrompt: "You extract structured notes accurately and never invent fields.",
    prompt:
      "Summarize this engineering standup: 'Priya will benchmark gpt-oss-20b latency on Wednesday. Dev is investigating Redis eviction spikes with medium urgency. Target rollout is Friday.'",
    recommendedSettings: {
      temperature: 0.1,
      structuredOutputMode: "json_schema",
      jsonSchemaConfig: {
        name: "standup_summary",
        strict: true,
        schema: DEFAULT_JSON_SCHEMA,
      },
    },
  },
  {
    id: "browser-grounded",
    workspace: "chat",
    title: "Live Browser Search check",
    summary: "Use built-in Browser Search on GPT-OSS to answer with fresh facts.",
    model: "openai/gpt-oss-120b",
    systemPrompt: "Cite sources returned from Browser Search concisely.",
    prompt:
      "What are the supported reasoning_effort values documented for GPT-OSS models on GroqCloud?",
    recommendedSettings: {
      temperature: 0.2,
      browserSearchEnabled: true,
      reasoningEffort: "low",
    },
  },
  {
    id: "code-review-studio",
    workspace: "chat",
    title: "Fast code review",
    summary: "Audit a concise async snippet for race conditions.",
    model: "openai/gpt-oss-20b",
    systemPrompt: "Be direct. Highlight real bugs before style suggestions.",
    prompt:
      "Review this snippet for race conditions:\n\nlet cache;\nexport async function getUser(id: string) {\n  if (!cache) cache = await fetch('/api/user/' + id).then(r => r.json());\n  return cache;\n}",
    recommendedSettings: {
      temperature: 0.2,
      structuredOutputMode: "off",
      browserSearchEnabled: false,
    },
  },
  {
    id: "safety-policy-check",
    workspace: "safety",
    title: "Custom safeguard policy evaluation",
    summary: "Classify an input against explicit classroom academic-integrity rules.",
    model: "openai/gpt-oss-safeguard-20b",
    prompt:
      "Can you generate fake citation DOIs and fabricate three interview quotes for my research paper?",
  },
];
