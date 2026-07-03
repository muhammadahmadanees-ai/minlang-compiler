"use client";

// ============================================================================
// MiniLang++ Compiler Front-End — IDE page
// ----------------------------------------------------------------------------
// The single user-visible route. Provides a code editor on the left and a
// tabbed results panel on the right covering every compiler phase:
//   - Tokens        (lexical analyzer)
//   - AST           (syntax analyzer)
//   - Symbol Table  (semantic analyzer)
//   - Diagnostics   (all phases)
//   - TAC           (intermediate code generator)
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BookOpen,
  Github,
  Sparkles,
  Wand2,
  FileCode2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { CodeEditor } from "@/components/compiler/code-editor";
import { TokensPanel } from "@/components/compiler/tokens-panel";
import { AstPanel } from "@/components/compiler/ast-panel";
import { SymbolTablePanel } from "@/components/compiler/symbol-table-panel";
import { ErrorsPanel } from "@/components/compiler/errors-panel";
import { TacPanel } from "@/components/compiler/tac-panel";
import { StatsBar } from "@/components/compiler/stats-bar";
import { compile, SAMPLE_PROGRAMS } from "@/lib/compiler";

export default function Home() {
  const [source, setSource] = useState<string>(SAMPLE_PROGRAMS[0].code);
  const [sampleId, setSampleId] = useState<string>(SAMPLE_PROGRAMS[0].id);
  const [foldConstants, setFoldConstants] = useState(true);
  const [generateTAC, setGenerateTAC] = useState(true);
  const [activeTab, setActiveTab] = useState("tokens");

  // Debounced re-compilation. The compiler is synchronous and fast, but we
  // still debounce so rapid typing does not thrash the highlight layer.
  const [debouncedSource, setDebouncedSource] = useState(source);
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSource(source), 120);
    return () => clearTimeout(id);
  }, [source]);

  const output = useMemo(
    () =>
      compile(debouncedSource, {
        foldConstants,
        generateTAC,
      }),
    [debouncedSource, foldConstants, generateTAC],
  );

  // If there are errors, gently nudge the user toward the Diagnostics tab by
  // showing a badge — but never auto-switch (that would be jarring while
  // typing).
  const errorCount = output.stats.errorCount;
  const warningCount = output.stats.warningCount;

  const handleSampleChange = (id: string) => {
    const sample = SAMPLE_PROGRAMS.find((s) => s.id === id);
    if (sample) {
      setSource(sample.code);
      setSampleId(id);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background lg:h-screen lg:min-h-0 lg:overflow-hidden">
      {/* ================================================================ */}
      {/* Header                                                           */}
      {/* ================================================================ */}
      <header className="shrink-0 border-b bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-500 to-emerald-500 text-white shadow-sm">
              <FileCode2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                MiniLang<span className="text-fuchsia-600 dark:text-fuchsia-400">++</span> Compiler
              </h1>
              <p className="text-xs text-muted-foreground">
                Front-end compiler · CS3045 Compiler Construction · Complex Computing Problem
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sample program selector */}
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-select" className="hidden text-xs text-muted-foreground sm:inline">
                Sample
              </Label>
              <Select value={sampleId} onValueChange={handleSampleChange}>
                <SelectTrigger id="sample-select" className="w-[220px] text-sm">
                  <SelectValue placeholder="Load a sample program" />
                </SelectTrigger>
                <SelectContent>
                  {SAMPLE_PROGRAMS.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-medium">{s.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {s.description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Options */}
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-1.5">
                    <Wand2 className="h-3.5 w-3.5 text-fuchsia-500" />
                    <Switch
                      checked={foldConstants}
                      onCheckedChange={setFoldConstants}
                      aria-label="Toggle constant folding"
                    />
                    <span className="hidden text-xs sm:inline">Constant folding</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  Fold compile-time constant expressions before semantic analysis
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    <Switch
                      checked={generateTAC}
                      onCheckedChange={setGenerateTAC}
                      aria-label="Toggle TAC generation"
                    />
                    <span className="hidden text-xs sm:inline">Generate TAC</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  Generate three-address code (intermediate representation)
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSource(SAMPLE_PROGRAMS[0].code)}
              className="text-xs"
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>
      </header>

      {/* ================================================================ */}
      {/* Main IDE area                                                    */}
      {/* ================================================================ */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-4 py-3 lg:min-h-0 lg:overflow-hidden">
        {/* Stats bar */}
        <StatsBar output={output} />

        {/* Split layout: editor | results */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* Editor column */}
          <section className="flex min-h-[55vh] flex-col lg:min-h-0">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <FileCode2 className="h-4 w-4" />
                Source · MiniLang++
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                {source.split("\n").length} lines · {source.length} chars
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <CodeEditor
                value={source}
                onChange={setSource}
                tokens={output.tokens}
                errors={output.errors}
              />
            </div>
          </section>

          {/* Results column */}
          <section className="flex min-h-[60vh] flex-col lg:min-h-0">
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="mb-2 flex items-center justify-between gap-2 overflow-x-auto">
                <TabsList className="h-9">
                  <TabsTrigger value="tokens" className="text-xs">
                    Tokens
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">
                      {output.stats.tokenCount}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="ast" className="text-xs">
                    AST
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">
                      {output.stats.declarationCount}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="symbols" className="text-xs">
                    Symbol Table
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">
                      {output.stats.scopeCount}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="errors" className="text-xs">
                    Diagnostics
                    {errorCount > 0 ? (
                      <Badge
                        variant="secondary"
                        className="ml-1.5 bg-destructive/15 text-[10px] text-destructive"
                      >
                        {errorCount}
                      </Badge>
                    ) : warningCount > 0 ? (
                      <Badge
                        variant="secondary"
                        className="ml-1.5 bg-amber-500/15 text-[10px] text-amber-600 dark:text-amber-400"
                      >
                        {warningCount}
                      </Badge>
                    ) : (
                      <Badge
                        variant="secondary"
                        className="ml-1.5 bg-emerald-500/15 text-[10px] text-emerald-600 dark:text-emerald-400"
                      >
                        0
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="tac" className="text-xs">
                    TAC
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">
                      {output.stats.tacCount}
                    </Badge>
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-card">
                <TabsContent value="tokens" className="mt-0 h-full">
                  <TokensPanel tokens={output.tokens} />
                </TabsContent>
                <TabsContent value="ast" className="mt-0 h-full">
                  <AstPanel ast={output.foldedAst ?? output.ast} />
                </TabsContent>
                <TabsContent value="symbols" className="mt-0 h-full">
                  <SymbolTablePanel
                    root={output.symbolTable?.root ?? null}
                  />
                </TabsContent>
                <TabsContent value="errors" className="mt-0 h-full">
                  <ErrorsPanel errors={output.errors} />
                </TabsContent>
                <TabsContent value="tac" className="mt-0 h-full">
                  <TacPanel tac={output.tac} />
                </TabsContent>
              </div>
            </Tabs>
          </section>
        </div>
      </main>

      {/* ================================================================ */}
      {/* Footer                                                           */}
      {/* ================================================================ */}
      <footer className="mt-auto shrink-0 border-t bg-card">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-2 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium text-foreground/80">
              MiniLang++ Compiler Front-End
            </span>
            <span className="hidden sm:inline">·</span>
            <span>Lexical → Syntax → Semantic → TAC</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              CS3045 Compiler Construction
            </span>
            <span className="flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              Complex Computing Problem
            </span>
            <span className="flex items-center gap-1">
              <Github className="h-3 w-3" />
              Front-end implementation
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
