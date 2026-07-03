"use client";

// ============================================================================
// TacPanel — renders the generated three-address code as a numbered listing.
// Comments (right-aligned, dimmed) show the source construct each block came
// from, making the mapping from AST -> TAC easy to follow.
// ============================================================================

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Terminal } from "lucide-react";
import type { TacResult } from "@/lib/compiler/types";

interface TacPanelProps {
  tac: TacResult | null;
}

export function TacPanel({ tac }: TacPanelProps) {
  if (!tac || tac.instructions.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Three-address code is generated after a successful parse. It will appear
        here once the AST is available.
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-3">
        {tac.entryFunction && (
          <div className="mb-3 flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs">
            <Terminal className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="text-muted-foreground">Entry point:</span>
            <Badge
              variant="secondary"
              className="font-mono text-[10px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {tac.entryFunction}()
            </Badge>
          </div>
        )}
        <div className="min-w-max rounded-lg border bg-card">
          <table className="w-full border-collapse font-mono text-sm">
            <tbody>
              {tac.instructions.map((inst) => {
                const isLabel = inst.text.endsWith(":");
                const isFuncBoundary =
                  inst.text.startsWith("func ") || inst.text.startsWith("end ");
                return (
                  <tr
                    key={inst.id}
                    className={
                      "border-b border-border/40 last:border-0 " +
                      (isLabel
                        ? "bg-muted/30"
                        : isFuncBoundary
                          ? "bg-violet-500/5 font-semibold"
                          : "hover:bg-muted/30")
                    }
                  >
                    <td className="w-12 select-none px-3 py-1 text-right text-xs text-muted-foreground/60">
                      {inst.id}
                    </td>
                    <td className="px-3 py-1 whitespace-pre">
                      {inst.text}
                    </td>
                    <td className="px-3 py-1 text-right text-xs text-muted-foreground/50">
                      {inst.comment ? `; ${inst.comment}` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ScrollArea>
  );
}
