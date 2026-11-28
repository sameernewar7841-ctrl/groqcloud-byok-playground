import { NextResponse } from "next/server";

export type GroqErrorCode =
  | "missing_api_key"
  | "unauthorized"
  | "rate_limited"
  | "flex_capacity"
  | "model_not_found"
  | "bad_request"
  | "aborted"
  | "upstream_error";

export function getApiKeyFromRequest(request: Request): string | null {
  const key = request.headers.get("x-groq-api-key")?.trim();
  if (!key) return null;
  return key;
}

export function unauthorizedKeyResponse() {
  return NextResponse.json(
    {
      error: "Connect a valid Groq API key to run requests.",
      code: "missing_api_key" satisfies GroqErrorCode,
    },
    { status: 401 }
  );
}

export function classifyGroqStatus(
  status: number,
  message: string
): GroqErrorCode {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 498) return "flex_capacity";
  if (status === 429) return "rate_limited";
  if (
    status === 404 ||
    message.toLowerCase().includes("does not exist") ||
    message.toLowerCase().includes("decommissioned")
  ) {
    return "model_not_found";
  }
  if (status >= 400 && status < 500) return "bad_request";
  return "upstream_error";
}

export async function mapGroqErrorResponse(upstream: Response) {
  const retryAfterHeader = upstream.headers.get("retry-after");
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;

  let message = `Groq API returned HTTP ${upstream.status}.`;
  let upstreamCode: string | undefined;

  try {
    const text = await upstream.text();
    if (text) {
      try {
        const parsed = JSON.parse(text);
        if (parsed?.error?.message) {
          message = String(parsed.error.message);
          upstreamCode = parsed.error.code ? String(parsed.error.code) : undefined;
        } else if (typeof parsed?.error === "string") {
          message = parsed.error;
        } else if (parsed?.message) {
          message = String(parsed.message);
        }
      } catch {
        message = text.slice(0, 500);
      }
    }
  } catch {
    // Ignore read error and fall back to status message
  }

  const code = classifyGroqStatus(upstream.status, message);

  return NextResponse.json(
    {
      error: message,
      code,
      upstreamCode,
      status: upstream.status,
      retryAfter:
        retryAfter !== undefined && !Number.isNaN(retryAfter) ? retryAfter : undefined,
    },
    { status: upstream.status }
  );
}

export function proxySseStream(upstream: Response, signal: AbortSignal): Response {
  if (!upstream.body) {
    return NextResponse.json(
      { error: "Upstream response stream was empty.", code: "upstream_error" },
      { status: 502 }
    );
  }

  const reader = upstream.body.getReader();

  const stream = new ReadableStream({
    async start(controller) {
      const handleAbort = () => {
        reader.cancel().catch(() => {});
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      if (signal.aborted) {
        handleAbort();
        return;
      }

      signal.addEventListener("abort", handleAbort, { once: true });

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        try {
          controller.close();
        } catch {
          // Ignore double-close on abort race
        }
      } catch (err) {
        if (!signal.aborted) {
          controller.error(err);
        }
      } finally {
        signal.removeEventListener("abort", handleAbort);
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
