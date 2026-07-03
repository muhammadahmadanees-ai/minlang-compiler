"use client";

// ============================================================================
// TokensPanel — renders the token stream produced by the lexical analyzer as
// a dense, color-coded table. Each row shows the token category, lexeme,
// position (line:col) and any literal value.
// ============================================================================

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import type { Token, TokenType } from "@/lib/compiler/types";

interface TokensPanelProps {
  tokens: Token[];
}

const CATEGORY_META: Record<
  TokenType,
  { label: string; className: string }
> = {
  KEYWORD: {
    label: "KEYWORD",
    className: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
  },
  IDENTIFIER: {
    label: "IDENTIFIER",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  INT_LITERAL: {
    label: "INT_LIT",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  FLOAT_LITERAL: {
    label: "FLOAT_LIT",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  BOOL_LITERAL: {
    label: "BOOL_LIT",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  OPERATOR: {
    label: "OPERATOR",
    className: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
  },
  DELIMITER: {
    label: "DELIMITER",
    className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  },
  EOF: {
    label: "EOF",
    className: "bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500",
  },
};

export function TokensPanel({ tokens }: TokensPanelProps) {
  const visible = tokens.filter((t) => t.type !== "EOF");

  if (visible.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        No tokens yet. Start writing MiniLang++ code on the left.
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="min-w-max p-3">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <th className="px-3 py-2 font-medium">Lexeme</th>
              <th className="px-3 py-2 font-medium">Position</th>
              <th className="px-3 py-2 font-medium">Literal value</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((t, idx) => {
              const meta = CATEGORY_META[t.type];
              return (
                <tr
                  key={idx}
                  className="border-b border-border/40 transition-colors hover:bg-muted/40"
                >
                  <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-1.5">
                    <Badge
                      variant="secondary"
                      className={`font-mono text-[10px] font-medium ${meta.className}`}
                    >
                      {meta.label}
                    </Badge>
                  </td>
                  <td className="px-3 py-1.5 font-mono">
                    {t.lexeme === " " || t.lexeme === "\t" ? (
                      <span className="text-muted-foreground">␣</span>
                    ) : (
                      t.lexeme
                    )}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    {t.line}:{t.column}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    {t.literal !== undefined ? String(t.literal) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </ScrollArea>
  );
}
