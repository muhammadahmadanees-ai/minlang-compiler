// ============================================================================
// MiniLang++ Compiler — Orchestrator
// ----------------------------------------------------------------------------
// Runs the full front-end pipeline:
//   1. Lexical analysis  -> tokens + lexical errors
//   2. Syntax analysis    -> AST + syntax errors (skipped if lexing fails hard)
//   3. Constant folding   -> simplified AST (optional challenge add-on)
//   4. Semantic analysis  -> symbol table + type info + semantic errors
//   5. TAC generation      -> three-address code (optional challenge add-on)
//
// The orchestrator is designed to keep going as far as possible: even if an
// earlier phase produces errors, later phases still run on whatever partial
// output is available so that the UI can show a complete picture.
// ============================================================================

import { tokenize } from "./lexer";
import { Parser } from "./parser";
import { foldConstants, SemanticAnalyzer } from "./semantic";
import { generateTAC } from "./tac";
import type {
  BlockNode,
  CompileError,
  ProgramNode,
  StatementNode,
  SymbolTableResult,
  TacResult,
  Token,
} from "./types";

export interface CompileOutput {
  tokens: Token[];
  ast: ProgramNode | null;
  /** AST after constant folding, for inspection. */
  foldedAst: ProgramNode | null;
  symbolTable: SymbolTableResult | null;
  tac: TacResult | null;
  errors: CompileError[];
  /** Per-phase token / node counts for the UI summary. */
  stats: {
    tokenCount: number;
    declarationCount: number;
    scopeCount: number;
    symbolCount: number;
    tacCount: number;
    errorCount: number;
    warningCount: number;
  };
}

export interface CompileOptions {
  /** Whether to run constant folding before semantic analysis. */
  foldConstants: boolean;
  /** Whether to generate three-address code. */
  generateTAC: boolean;
}

export function compile(
  source: string,
  options: CompileOptions = { foldConstants: true, generateTAC: true },
): CompileOutput {
  // --- Phase 1: Lexical analysis -----------------------------------------
  const lex = tokenize(source);
  let errors: CompileError[] = [...lex.errors];
  const tokens = lex.tokens;

  // --- Phase 2: Syntax analysis ------------------------------------------
  let ast: ProgramNode | null = null;
  if (tokens.length > 1 || errors.length === 0) {
    const parser = new Parser(tokens);
    const parseResult = parser.parse();
    ast = parseResult.ast;
    errors = errors.concat(parseResult.errors);
  }

  // --- Phase 3: Constant folding -----------------------------------------
  let foldedAst: ProgramNode | null = null;
  if (ast && options.foldConstants) {
    foldedAst = foldProgram(ast);
  } else {
    foldedAst = ast;
  }

  // --- Phase 4: Semantic analysis ----------------------------------------
  let symbolTable: SymbolTableResult | null = null;
  if (foldedAst) {
    const analyzer = new SemanticAnalyzer();
    const sem = analyzer.analyze(foldedAst);
    errors = errors.concat(sem.errors);
    symbolTable = sem.symbolTable;
  }

  // --- Phase 5: TAC generation -------------------------------------------
  let tac: TacResult | null = null;
  if (ast && options.generateTAC) {
    // TAC is generated from the (optionally folded) AST. We prefer the folded
    // AST so the generated code reflects the optimized tree.
    tac = generateTAC(foldedAst ?? ast);
  }

  return {
    tokens,
    ast,
    foldedAst,
    symbolTable,
    tac,
    errors,
    stats: {
      tokenCount: tokens.filter((t) => t.type !== "EOF").length,
      declarationCount: ast?.declarations.length ?? 0,
      scopeCount: symbolTable?.scopes.length ?? 0,
      symbolCount:
        symbolTable?.scopes.reduce((n, s) => n + s.symbols.length, 0) ?? 0,
      tacCount: tac?.instructions.length ?? 0,
      errorCount: errors.filter((e) => e.severity === "error").length,
      warningCount: errors.filter((e) => e.severity === "warning").length,
    },
  };
}

/** Folds every expression inside a whole program. */
function foldProgram(program: ProgramNode): ProgramNode {
  return {
    ...program,
    declarations: program.declarations.map((decl) => {
      if (decl.nodeType === "FunctionDecl") {
        return { ...decl, body: foldBlock(decl.body) };
      }
      // VarDecl at top level
      return decl.initializer
        ? { ...decl, initializer: foldConstants(decl.initializer) }
        : decl;
    }),
  };
}

function foldBlock(block: BlockNode): BlockNode {
  return {
    ...block,
    declarations: block.declarations.map((d) =>
      d.initializer ? { ...d, initializer: foldConstants(d.initializer) } : d,
    ),
    statements: block.statements.map(foldStatement),
  };
}

function foldStatement(stmt: StatementNode): StatementNode {
  switch (stmt.nodeType) {
    case "VarDecl":
      return stmt.initializer
        ? { ...stmt, initializer: foldConstants(stmt.initializer) }
        : stmt;
    case "ExpressionStatement":
      return { ...stmt, expression: foldConstants(stmt.expression) };
    case "Return":
      return stmt.value
        ? { ...stmt, value: foldConstants(stmt.value) }
        : stmt;
    case "If": {
      const ifStmt = stmt;
      return {
        ...ifStmt,
        condition: foldConstants(ifStmt.condition),
        thenBranch: foldBlock(ifStmt.thenBranch),
        elseBranch: ifStmt.elseBranch ? foldBlock(ifStmt.elseBranch) : null,
      };
    }
    case "While": {
      const whileStmt = stmt;
      return {
        ...whileStmt,
        condition: foldConstants(whileStmt.condition),
        body: foldBlock(whileStmt.body),
      };
    }
    case "Block":
      return foldBlock(stmt);
    default:
      return stmt;
  }
}

// ----------------------------------------------------------------------------
// Bundled sample programs for the UI's "Load sample" menu.
// ----------------------------------------------------------------------------

export interface SampleProgram {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const SAMPLE_PROGRAMS: SampleProgram[] = [
  {
    id: "max",
    label: "max() — the spec example",
    description: "The exact sample program from the MiniLang++ problem statement.",
    code: `// Sample MiniLang++ program from the project statement.
int max(int a, int b) {
  if (a > b) {
    return a;
  } else {
    return b;
  }
}

int main() {
  int x = 10;
  int y = 20;
  int z = max(x, y);
  return 0;
}`,
  },
  {
    id: "types",
    label: "Type checking demo",
    description: "Shows int / float widening, bool logic, and a deliberate type error.",
    code: `// Demonstrates type checking across int, float and bool.
float circle_area(float r) {
  float pi = 3.14159;
  return pi * r * r;
}

int main() {
  int radius = 5;
  float area = circle_area(radius);   // int -> float widening: OK
  bool is_big = area > 50.0;
  if (is_big) {
    return 1;
  }
  return 0;
}`,
  },
  {
    id: "scopes",
    label: "Nested scopes & while",
    description: "Variable shadowing across nested blocks plus a while loop.",
    code: `// Demonstrates nested scopes and a while loop.
int main() {
  int total = 0;
  int i = 0;
  while (i < 10) {
    int total = i * 2;        // shadows the outer 'total' inside this block
    total = total + 1;
    i = i + 1;
  }
  return total;               // returns 0 — the inner 'total' is gone
}`,
  },
  {
    id: "errors",
    label: "Error showcase",
    description: "Contains lexical, syntactic and semantic errors to exercise every phase.",
    code: `// This program intentionally contains multiple errors so you can see how
// each compiler phase reports them with line/column info.
int add(int a, int b) {
  return a + b
}

int main() {
  int x = 10
  int y = 20;
  int z = add(x);             // wrong number of arguments
  bool flag = x + y;          // type mismatch: assigning int to bool
  int w = undeclared_var;     // undeclared identifier
  return w;
  @                           // invalid character
}`,
  },
  {
    id: "constfold",
    label: "Constant folding demo",
    description: "Compile-time constant expressions that should be folded.",
    code: `// All of these initializers are foldable at compile time.
int main() {
  int a = 2 + 3 * 4;          // -> 14
  int b = (10 - 2) / 2;       // -> 4.0 (float, because of /)
  bool c = !false && true;    // -> true
  int d = -5 + 10;            // -> 5
  return a;
}`,
  },
];
