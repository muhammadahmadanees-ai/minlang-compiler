"use client";

// ============================================================================
// CodeEditor — a lightweight syntax-highlighted editor for MiniLang++.
// ----------------------------------------------------------------------------
// Implementation notes:
//   - A transparent <textarea> sits on top of a <pre> that renders the
//     highlighted source. Both share identical font metrics so the caret
//     aligns perfectly with the highlighted text underneath.
//   - The line-number gutter is rendered in a third column and its scroll is
//     kept in sync with the textarea.
//   - Highlighting is driven by the SAME tokenizer the compiler uses, so the
//     colors you see always match the real token categories.
// ============================================================================

import { useEffect, useMemo, useRef } from "react";
import type { CompileError, Token } from "@/lib/compiler/types";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  tokens: Token[];
  errors: CompileError[];
}

const TOKEN_COLORS: Record<string, string> = {
  KEYWORD: "text-fuchsia-600 dark:text-fuchsia-400 font-medium",
  IDENTIFIER: "text-foreground",
  INT_LITERAL: "text-emerald-600 dark:text-emerald-400",
  FLOAT_LITERAL: "text-emerald-600 dark:text-emerald-400",
  BOOL_LITERAL: "text-amber-600 dark:text-amber-400",
  OPERATOR: "text-teal-600 dark:text-teal-400",
  DELIMITER: "text-muted-foreground",
  EOF: "",
};

export function CodeEditor({
  value,
  onChange,
  tokens,
  errors,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  // Keep the highlight layer and the gutter in sync with the textarea scroll.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const handleScroll = () => {
      if (preRef.current) {
        preRef.current.scrollTop = ta.scrollTop;
        preRef.current.scrollLeft = ta.scrollLeft;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
    };
    ta.addEventListener("scroll", handleScroll);
    return () => ta.removeEventListener("scroll", handleScroll);
  }, []);

  // Handle Tab key — insert two spaces instead of moving focus.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = value.slice(0, start) + "  " + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const lineCount = useMemo(() => value.split("\n").length, [value]);

  // Build the highlighted HTML. We escape HTML and wrap each token in a span.
  const highlightedHtml = useMemo(() => {
    if (value.length === 0) return "";
    const chars: string[] = [];
    let i = 0;
    const escape = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Compute token spans (start, end) over the source by replaying positions.
    const spans: { start: number; end: number; token: Token }[] = [];
    const lines = value.split("\n");
    const lineOffsets: number[] = [];
    let off = 0;
    for (const ln of lines) {
      lineOffsets.push(off);
      off += ln.length + 1; // +1 for newline
    }
    for (const t of tokens) {
      if (t.type === "EOF") continue;
      const start = (lineOffsets[t.line - 1] ?? 0) + (t.column - 1);
      const end = start + t.lexeme.length;
      spans.push({ start, end, token: t });
    }
    spans.sort((a, b) => a.start - b.start);

    let spanIdx = 0;
    while (i < value.length) {
      if (spanIdx < spans.length && spans[spanIdx].start === i) {
        const span = spans[spanIdx];
        const cls = TOKEN_COLORS[span.token.type] ?? "";
        const text = escape(value.slice(span.start, span.end));
        if (cls) {
          chars.push(`<span class="${cls}">${text}</span>`);
        } else {
          chars.push(text);
        }
        i = span.end;
        spanIdx += 1;
      } else {
        chars.push(escape(value[i]));
        i += 1;
      }
    }
    return chars.join("");
  }, [value, tokens]);

  // Lines that have at least one error — for gutter marking.
  const errorLines = useMemo(() => {
    const set = new Set<number>();
    for (const err of errors) set.add(err.line);
    return set;
  }, [errors]);

  return (
    <div className="relative flex h-full min-h-0 overflow-hidden rounded-lg border bg-card font-mono text-sm">
      {/* Gutter */}
      <div
        ref={gutterRef}
        className="select-none overflow-hidden border-r bg-muted/40 px-2 py-3 text-right text-muted-foreground/70"
        aria-hidden
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div
            key={i}
            className={
              errorLines.has(i + 1)
                ? "flex items-center justify-end gap-1 text-destructive"
                : "leading-6"
            }
          >
            {errorLines.has(i + 1) ? (
              <>
                <span className="text-destructive">●</span>
                <span>{i + 1}</span>
              </>
            ) : (
              <span>{i + 1}</span>
            )}
          </div>
        ))}
      </div>

      {/* Editor surface */}
      <div className="relative min-w-0 flex-1">
        {/* Highlight layer */}
        <pre
          ref={preRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-auto whitespace-pre px-3 py-3 leading-6 text-foreground"
          dangerouslySetInnerHTML={{
            __html: highlightedHtml + "\n",
          }}
        />
        {/* Editable layer */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="absolute inset-0 resize-none overflow-auto whitespace-pre bg-transparent px-3 py-3 leading-6 text-transparent caret-foreground outline-none"
          placeholder="// Write MiniLang++ code here…"
        />
      </div>
    </div>
  );
}
