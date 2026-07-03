"use client";

// ============================================================================
// SymbolTablePanel — renders the scope tree produced by the semantic analyzer.
// Each scope is a card; symbols are listed inside as a table. Nested scopes
// are indented to convey the parent/child relationship.
// ============================================================================

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Globe,
  FunctionSquare,
  Braces,
  CircleDot,
} from "lucide-react";
import type { ScopeNode, SymbolEntry, SymbolKind } from "@/lib/compiler/types";

interface SymbolTablePanelProps {
  root: ScopeNode | null;
}

const KIND_META: Record<
  SymbolKind,
  { label: string; className: string }
> = {
  variable: {
    label: "variable",
    className: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
  },
  parameter: {
    label: "parameter",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  function: {
    label: "function",
    className: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  },
};

function ScopeIcon({ scope }: { scope: ScopeNode }) {
  if (scope.depth === 0) return <Globe className="h-4 w-4 text-violet-500" />;
  if (scope.name.startsWith("function"))
    return <FunctionSquare className="h-4 w-4 text-fuchsia-500" />;
  return <Braces className="h-4 w-4 text-muted-foreground" />;
}

function ScopeCard({ scope, depth }: { scope: ScopeNode; depth: number }) {
  return (
    <div style={{ marginLeft: `${depth * 18}px` }} className="min-w-[520px]">
      <div className="rounded-lg border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <ScopeIcon scope={scope} />
          <span className="font-mono text-sm font-semibold">{scope.name}</span>
          <Badge variant="outline" className="ml-1 text-[10px]">
            depth {scope.depth}
          </Badge>
          <Badge variant="secondary" className="text-[10px]">
            {scope.symbols.length} symbol{scope.symbols.length === 1 ? "" : "s"}
          </Badge>
        </div>

        {scope.symbols.length === 0 ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">
            No symbols declared in this scope.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr className="border-b">
                <th className="px-3 py-1.5 font-medium">Name</th>
                <th className="px-3 py-1.5 font-medium">Kind</th>
                <th className="px-3 py-1.5 font-medium">Type</th>
                <th className="px-3 py-1.5 font-medium">Signature / flags</th>
                <th className="px-3 py-1.5 font-medium">Declared at</th>
              </tr>
            </thead>
            <tbody>
              {scope.symbols.map((sym: SymbolEntry) => {
                const kind = KIND_META[sym.kind];
                const signature =
                  sym.kind === "function"
                    ? `(${sym.paramTypes?.join(", ") ?? ""}) → ${sym.returnType}`
                    : [
                        sym.initialized ? "initialized" : "uninitialized",
                        sym.used ? "used" : "unused",
                      ].join(", ");
                return (
                  <tr
                    key={sym.id}
                    className="border-b border-border/40 last:border-0 hover:bg-muted/40"
                  >
                    <td className="px-3 py-1.5 font-mono font-medium">
                      {sym.name}
                    </td>
                    <td className="px-3 py-1.5">
                      <Badge
                        variant="secondary"
                        className={`text-[10px] ${kind.className}`}
                      >
                        {kind.label}
                      </Badge>
                    </td>
                    <td className="px-3 py-1.5 font-mono text-muted-foreground">
                      {sym.dataType}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                      {signature}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                      <CircleDot className="mr-1 inline h-3 w-3" />
                      {sym.line}:{sym.column}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {scope.children.length > 0 && (
        <div className="mt-3 space-y-3">
          {scope.children.map((child) => (
            <ScopeCard key={child.id} scope={child} depth={1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function SymbolTablePanel({ root }: SymbolTablePanelProps) {
  if (!root) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        The symbol table is built during semantic analysis. It will appear here
        once the AST is available.
      </div>
    );
  }
  return (
    <ScrollArea className="h-full">
      <div className="p-3">
        <ScopeCard scope={root} depth={0} />
      </div>
    </ScrollArea>
  );
}
