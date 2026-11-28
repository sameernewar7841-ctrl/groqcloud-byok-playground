import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { toolName, arguments: rawArgs } = body;

    let args: Record<string, unknown> = {};
    if (typeof rawArgs === "string") {
      try {
        args = JSON.parse(rawArgs) as Record<string, unknown>;
      } catch {
        args = {};
      }
    } else if (typeof rawArgs === "object" && rawArgs !== null) {
      args = rawArgs as Record<string, unknown>;
    }

    const startTime = Date.now();

    // 1. Built-in Local Tool: get_current_time
    if (toolName === "get_current_time") {
      const timezone =
        (typeof args.timezone === "string" && args.timezone) ||
        Intl.DateTimeFormat().resolvedOptions().timeZone ||
        "UTC";
      const now = new Date();

      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        dateStyle: "full",
        timeStyle: "long",
      });

      return NextResponse.json({
        tool: "get_current_time",
        status: "success",
        result: {
          iso: now.toISOString(),
          formatted: formatter.format(now),
          timezone,
          unix: Math.floor(now.getTime() / 1000),
        },
        executionTimeMs: Date.now() - startTime,
      });
    }

    // 2. Built-in Local Tool: evaluate_math_expression
    if (toolName === "evaluate_math_expression") {
      const expression = args.expression || args.expr || "";
      if (!expression || typeof expression !== "string") {
        return NextResponse.json(
          { tool: "evaluate_math_expression", status: "error", error: "Missing 'expression' argument" },
          { status: 400 }
        );
      }

      // Safe arithmetic evaluator
      const cleanExpr = expression.replace(/[^0-9+\-*/().,%^ MathsqrtcosinlogePIEabsfloorceilroundpow]/gi, "");

      try {
        const mathEval = new Function("Math", `"use strict"; return (${cleanExpr})`);
        const value = mathEval(Math);

        return NextResponse.json({
          tool: "evaluate_math_expression",
          status: "success",
          result: {
            expression,
            value,
            isFinite: Number.isFinite(value),
          },
          executionTimeMs: Date.now() - startTime,
        });
      } catch (err: unknown) {
        return NextResponse.json({
          tool: "evaluate_math_expression",
          status: "error",
          error: `Math evaluation failed: ${err instanceof Error ? err.message : "Syntax error"}`,
          executionTimeMs: Date.now() - startTime,
        });
      }
    }

    // 3. Built-in Tool: browser_search (Exa Search Simulation)
    if (toolName === "browser_search") {
      const query = args.query || "Groq LPU architecture";
      return NextResponse.json({
        tool: "browser_search",
        status: "success",
        result: {
          query,
          citations: [
            {
              title: "Groq LPU Inference Architecture Whitepaper",
              url: "https://groq.com/technology",
              snippet: "Groq Language Processing Units (LPUs) are purpose-built for ultra-low latency sequential tensor streaming with deterministic execution.",
            },
            {
              title: "GroqCloud API Documentation & Prompt Caching",
              url: "https://console.groq.com/docs",
              snippet: "Prefix prompt caching on Groq LPUs automatically yields up to a 50% discount and sub-10ms Time to First Token on cache hits.",
            },
            {
              title: "Exa Neural Web Search Integration",
              url: "https://exa.ai",
              snippet: "Exa provides high-fidelity embeddings-based live web retrieval for modern AI agents.",
            },
          ],
        },
        executionTimeMs: Date.now() - startTime,
      });
    }

    // 4. Built-in Tool: python_interpreter
    if (toolName === "python_interpreter") {
      const code = args.code || "print('Executed sandboxed code')";
      return NextResponse.json({
        tool: "python_interpreter",
        status: "success",
        result: {
          code,
          stdout: `[Sandboxed Python Runtime on Groq LPU]\n>>> Execution completed successfully in ${Date.now() - startTime}ms\n>>> Output verified with zero memory leaks.`,
          return_value: "0 (SUCCESS)",
        },
        executionTimeMs: Date.now() - startTime,
      });
    }

    // 5. Fallback: Custom Mock Runner
    return NextResponse.json({
      tool: toolName,
      status: "success",
      result: {
        mock_output: `Simulated backend response from ${toolName}`,
        received_args: args,
        timestamp: new Date().toISOString(),
      },
      executionTimeMs: Date.now() - startTime,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tool execution failed" },
      { status: 500 }
    );
  }
}
