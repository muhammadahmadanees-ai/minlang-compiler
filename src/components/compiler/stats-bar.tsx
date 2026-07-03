"use client";

// ============================================================================
// StatsBar — compact summary of the current compilation: token count,
// declarations, scopes, symbols, TAC instructions and the error/warning tally.
// ============================================================================

import {
  Hash,
  FileCode2,
  Layers,
  Database,
  ListOrdered,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import type { CompileOutput } from "@/lib/compiler";

interface StatsBarProps {
  output: CompileOutput;
}

interface StatItem {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  tone: "default" | "error" | "warning";
}

export function StatsBar({ output }: StatsBarProps) {
  const { stats } = output;
  const items: StatItem[] = [
    {
      icon: <Hash className="h-3.5 w-3.5" />,
      label: "Tokens",
      value: stats.tokenCount,
      tone: "default",
    },
    {
      icon: <FileCode2 className="h-3.5 w-3.5" />,
      label: "Declarations",
      value: stats.declarationCount,
      tone: "default",
    },
    {
      icon: <Layers className="h-3.5 w-3.5" />,
      label: "Scopes",
      value: stats.scopeCount,
      tone: "default",
    },
    {
      icon: <Database className="h-3.5 w-3.5" />,
      label: "Symbols",
      value: stats.symbolCount,
      tone: "default",
    },
    {
      icon: <ListOrdered className="h-3.5 w-3.5" />,
      label: "TAC instr.",
      value: stats.tacCount,
      tone: "default",
    },
    {
      icon: <XCircle className="h-3.5 w-3.5" />,
      label: "Errors",
      value: stats.errorCount,
      tone: stats.errorCount > 0 ? "error" : "default",
    },
    {
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
      label: "Warnings",
      value: stats.warningCount,
      tone: stats.warningCount > 0 ? "warning" : "default",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <div
          key={item.label}
          className={
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs " +
            (item.tone === "error"
              ? "border-destructive/40 bg-destructive/5 text-destructive"
              : item.tone === "warning"
                ? "border-amber-500/40 bg-amber-500/5 text-amber-600 dark:text-amber-400"
                : "border-border bg-muted/40 text-muted-foreground")
          }
        >
          <span className="opacity-70">{item.icon}</span>
          <span className="font-semibold text-foreground">{item.value}</span>
          <span className="hidden sm:inline">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
