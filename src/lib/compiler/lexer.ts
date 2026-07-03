// ============================================================================
// MiniLang++ Compiler — Lexical Analyzer (Scanner)
// ============================================================================
// Transforms raw MiniLang++ source text into a stream of tokens. The scanner
// tracks line / column information precisely so that later phases (and the
// user-facing error panel) can point at the exact location of a problem.
//
// The lexer is a hand-written deterministic scanner. It is intentionally not
// regex-based so that error recovery and column tracking stay exact.
// ============================================================================

import { KEYWORDS, type CompileError, type Token, type TokenType } from "./types";

// Operator / delimiter tables. Multi-character operators must be matched
// before their single-character prefixes.
const MULTI_CHAR_OPERATORS = ["==", "!=", "<=", ">=", "&&", "||"];
const SINGLE_CHAR_OPERATORS = new Set([
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "=",
  "!",
]);

const DELIMITERS = new Set(["(", ")", "{", "}", ",", ";"]);

export interface LexResult {
  tokens: Token[];
  errors: CompileError[];
}

/** Convenience class exposing `peek()` and `previous()` over a token list. */
export class TokenStream {
  private tokens: Token[];
  private current = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  peek(offset = 0): Token {
    const idx = this.current + offset;
    if (idx >= this.tokens.length) {
      return this.tokens[this.tokens.length - 1];
    }
    return this.tokens[idx];
  }

  previous(): Token {
    return this.tokens[Math.max(0, this.current - 1)];
  }

  isAtEnd(): boolean {
    return this.peek().type === "EOF";
  }

  advance(): Token {
    if (!this.isAtEnd()) this.current += 1;
    return this.previous();
  }

  check(type: TokenType, lexeme?: string): boolean {
    const t = this.peek();
    if (t.type !== type) return false;
    if (lexeme !== undefined && t.lexeme !== lexeme) return false;
    return true;
  }

  match(type: TokenType, lexeme?: string): boolean {
    if (this.check(type, lexeme)) {
      this.advance();
      return true;
    }
    return false;
  }
}

export function tokenize(source: string): LexResult {
  const tokens: Token[] = [];
  const errors: CompileError[] = [];

  let start = 0;
  let current = 0;
  let line = 1;
  let column = 1;

  const isAtEnd = () => current >= source.length;

  const advance = (): string => {
    const ch = source[current];
    current += 1;
    if (ch === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  // Look at the current character without consuming it.
  const peekChar = (offset = 0): string => {
    if (current + offset >= source.length) return "\0";
    return source[current + offset];
  };

  const addToken = (
    type: TokenType,
    lexeme: string,
    literal?: number | boolean,
    keywordKind?: Token["keywordKind"],
  ) => {
    // Recompute the starting column of the token: current column minus the
    // length we have already consumed for this lexeme.
    const tokenStartColumn = Math.max(1, column - lexeme.length);
    tokens.push({
      type,
      lexeme,
      line,
      column: tokenStartColumn,
      literal,
      keywordKind,
    });
  };

  while (!isAtEnd()) {
    start = current;
    const ch = source[current];

    // --- Whitespace -------------------------------------------------------
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }

    // --- Comments (// line comments and /* block comments */) ------------
    if (ch === "/" && peekChar(1) === "/") {
      while (!isAtEnd() && peekChar() !== "\n") advance();
      continue;
    }
    if (ch === "/" && peekChar(1) === "*") {
      const startLine = line;
      const startCol = column;
      advance(); // consume '/'
      advance(); // consume '*'
      while (!isAtEnd() && !(peekChar() === "*" && peekChar(1) === "/")) {
        advance();
      }
      if (isAtEnd()) {
        errors.push({
          severity: "error",
          message: "Unterminated block comment.",
          line: startLine,
          column: startCol,
          phase: "lexical",
        });
      } else {
        advance(); // consume '*'
        advance(); // consume '/'
      }
      continue;
    }

    // --- Numbers (int / float) -------------------------------------------
    if (isDigit(ch)) {
      consumeNumber();
      continue;
    }

    // --- Identifiers & keywords ------------------------------------------
    if (isAlpha(ch)) {
      consumeIdentifierOrKeyword();
      continue;
    }

    // --- String-less single & multi-char operators -----------------------
    if (ch === "=" || ch === "!" || ch === "<" || ch === ">" || ch === "&" || ch === "|") {
      const twoChar = ch + peekChar(1);
      if (MULTI_CHAR_OPERATORS.includes(twoChar)) {
        advance();
        advance();
        addToken("OPERATOR", twoChar);
        continue;
      }
      // A lone '&' or '|' is illegal (we only support && / ||).
      if (ch === "&" || ch === "|") {
        const errLine = line;
        const errCol = column;
        advance();
        errors.push({
          severity: "error",
          message: `Unexpected character '${ch}'. Did you mean '${ch}${ch}'?`,
          line: errLine,
          column: errCol,
          phase: "lexical",
        });
        continue;
      }
      advance();
      addToken("OPERATOR", ch);
      continue;
    }

    if (SINGLE_CHAR_OPERATORS.has(ch)) {
      advance();
      addToken("OPERATOR", ch);
      continue;
    }

    if (DELIMITERS.has(ch)) {
      advance();
      addToken("DELIMITER", ch);
      continue;
    }

    // --- Anything else is an invalid lexeme ------------------------------
    const errLine = line;
    const errCol = column;
    const bad = advance();
    errors.push({
      severity: "error",
      message: `Invalid character '${bad}' (code ${bad.charCodeAt(0)}).`,
      line: errLine,
      column: errCol,
      phase: "lexical",
    });
  }

  // EOF sentinel — keeps the parser simple.
  tokens.push({
    type: "EOF",
    lexeme: "",
    line,
    column,
  });

  return { tokens, errors };

  // ---- nested helpers (close over the scanner state) -------------------

  function isDigit(c: string): boolean {
    return c >= "0" && c <= "9";
  }

  function isAlpha(c: string): boolean {
    return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
  }

  function isAlphaNumeric(c: string): boolean {
    return isAlpha(c) || isDigit(c);
  }

  function consumeNumber(): void {
    let hasDot = false;
    while (!isAtEnd() && (isDigit(peekChar()) || (!hasDot && peekChar() === "." && isDigit(peekChar(1))))) {
      if (peekChar() === ".") hasDot = true;
      advance();
    }
    const text = source.slice(start, current);
    const literal = hasDot ? parseFloat(text) : parseInt(text, 10);
    addToken(hasDot ? "FLOAT_LITERAL" : "INT_LITERAL", text, literal);
  }

  function consumeIdentifierOrKeyword(): void {
    while (!isAtEnd() && isAlphaNumeric(peekChar())) advance();
    const text = source.slice(start, current);
    if (KEYWORDS.has(text)) {
      let keywordKind: Token["keywordKind"];
      let literal: boolean | undefined;
      if (text === "true") {
        keywordKind = "boolean";
        literal = true;
      } else if (text === "false") {
        keywordKind = "boolean";
        literal = false;
      } else if (text === "int" || text === "float" || text === "bool") {
        keywordKind = "type";
      } else if (text === "void") {
        keywordKind = "void";
      } else if (text === "return") {
        keywordKind = "return";
      } else {
        keywordKind = "control";
      }
      addToken("KEYWORD", text, literal, keywordKind);
    } else {
      addToken("IDENTIFIER", text);
    }
  }
}
