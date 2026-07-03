"use client";

// ============================================================================
// ErrorsPanel — renders every diagnostic produced by the compiler, grouped
// and color-coded by severity and phase. Each row shows the message, the
// phase that emitted it and the precise source position.
// ============================================================================

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, XCircle, CheckCircle2 } from "lucide-react";
import type { CompileError } from "@/lib/compiler/types";

interface ErrorsPanelProps {
  errors: CompileError[];
}

const PHASE_LABEL: Record<CompileError["phase"], string> = {
  lexical: "LEXICAL",
  syntax: "SYNTAX",
  semantic: "SEMANTIC",
};

const PHASE_CLASS: Record<CompileError["phase"], string> = {
  lexical: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
  syntax: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  semantic: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
};

export function ErrorsPanel({ errors }: ErrorsPanelProps) {
  if (errors.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-500" />
        <p className="text-sm font-medium text-foreground">
          No diagnostics — the program passed all compiler phases.
        </p>
        <p className="text-xs text-muted-foreground">
          Lexical, syntax and semantic analysis all completed cleanly.
        </p>
      </div>
    );
  }

  // Sort: errors before warnings, then by line, then by phase order.
  const sorted = [...errors].sort((a, b) => {
    if (a.severity !== b.severity)
      return a.severity === "error" ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    if (a.column !== b.column) return a.column - b.column;
    return 0;
  });

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-2 p-3">
        {sorted.map((err, idx) => {
          const isError = err.severity === "error";
          return (
            <div
              key={idx}
              className={
                "flex items-start gap-3 rounded-lg border p-3 text-sm " +
                (isError
                  ? "border-destructive/30 bg-destructive/5"
                  : "border-amber-500/30 bg-amber-500/5")
              }
            >
              <span className="mt-0.5 shrink-0">
                {isError ? (
                  <XCircle className="h-4 w-4 text-destructive" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={`text-[10px] font-semibold ${PHASE_CLASS[err.phase]}`}
                  >
                    {PHASE_LABEL[err.phase]}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      "text-[10px] " +
                      (isError
                        ? "border-destructive/40 text-destructive"
                        : "border-amber-500/40 text-amber-600 dark:text-amber-400")
                    }
                  >
                    {isError ? "error" : "warning"}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    line {err.line}, col {err.column}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-foreground/90">
                  {err.message}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}
