// ============================================================================
// MiniLang++ Compiler — Core Type Definitions
// ============================================================================
// Shared types for the lexical analyzer, parser, semantic analyzer and the
// three-address code generator. Everything is strongly typed so that the
// front-end can be rendered predictably.
// ============================================================================

// ----------------------------------------------------------------------------
// Lexical Analysis
// ----------------------------------------------------------------------------

export type TokenType =
  // Literals & identifiers
  | "INT_LITERAL"
  | "FLOAT_LITERAL"
  | "BOOL_LITERAL"
  | "IDENTIFIER"
  // Keywords
  | "KEYWORD"
  // Operators
  | "OPERATOR"
  // Delimiters
  | "DELIMITER"
  // End of file
  | "EOF";

/** The set of reserved keywords in MiniLang++. */
export const KEYWORDS: ReadonlySet<string> = new Set([
  "int",
  "float",
  "bool",
  "void",
  "if",
  "else",
  "while",
  "return",
  "true",
  "false",
]);

/** A primitive / declared type of a MiniLang++ expression. */
export type DataType = "int" | "float" | "bool" | "void" | "error";

export interface Token {
  /** Discriminator for the token category. */
  type: TokenType;
  /** Raw lexeme as it appeared in source. */
  lexeme: string;
  /** 1-based line number where the token starts. */
  line: number;
  /** 1-based column number where the token starts. */
  column: number;
  /**
   * Optional literal value. Populated for numeric / boolean literals so the
   * later phases do not need to re-parse the lexeme.
   */
  literal?: number | boolean;
  /** Category of keyword, when this token is a KEYWORD. */
  keywordKind?:
    | "type"
    | "control"
    | "return"
    | "boolean"
    | "void";
}

/** A lexical / syntactic / semantic diagnostic produced by the compiler. */
export interface CompileError {
  /** Severity of the diagnostic. */
  severity: "error" | "warning";
  /** Human readable message. */
  message: string;
  /** 1-based line where the problem was detected. */
  line: number;
  /** 1-based column where the problem was detected. */
  column: number;
  /** Which compiler phase produced the diagnostic. */
  phase: "lexical" | "syntax" | "semantic";
}

// ----------------------------------------------------------------------------
// Abstract Syntax Tree
// ----------------------------------------------------------------------------

/** Base properties shared by every AST node. */
export interface AstNodeBase {
  /** Position of the first token of the node. */
  line: number;
  column: number;
}

export interface ProgramNode extends AstNodeBase {
  nodeType: "Program";
  declarations: DeclarationNode[];
}

export type DeclarationNode = FunctionDeclNode | VarDeclNode;

export interface FunctionDeclNode extends AstNodeBase {
  nodeType: "FunctionDecl";
  returnType: DataType;
  name: string;
  params: ParameterNode[];
  body: BlockNode;
}

export interface ParameterNode extends AstNodeBase {
  nodeType: "Parameter";
  paramType: DataType;
  name: string;
}

export interface VarDeclNode extends AstNodeBase {
  nodeType: "VarDecl";
  varType: DataType;
  name: string;
  initializer: ExpressionNode | null;
}

export interface BlockNode extends AstNodeBase {
  nodeType: "Block";
  declarations: VarDeclNode[];
  statements: StatementNode[];
}

export type StatementNode =
  | VarDeclNode
  | IfStatementNode
  | WhileStatementNode
  | ReturnStatementNode
  | ExpressionStatementNode
  | BlockNode;

export interface IfStatementNode extends AstNodeBase {
  nodeType: "If";
  condition: ExpressionNode;
  thenBranch: BlockNode;
  elseBranch: BlockNode | null;
}

export interface WhileStatementNode extends AstNodeBase {
  nodeType: "While";
  condition: ExpressionNode;
  body: BlockNode;
}

export interface ReturnStatementNode extends AstNodeBase {
  nodeType: "Return";
  value: ExpressionNode | null;
}

export interface ExpressionStatementNode extends AstNodeBase {
  nodeType: "ExpressionStatement";
  expression: ExpressionNode;
}

export type ExpressionNode =
  | BinaryOpNode
  | UnaryOpNode
  | AssignmentNode
  | LiteralNode
  | VariableNode
  | CallNode;

export interface BinaryOpNode extends AstNodeBase {
  nodeType: "BinaryOp";
  operator: string;
  left: ExpressionNode;
  right: ExpressionNode;
}

export interface UnaryOpNode extends AstNodeBase {
  nodeType: "UnaryOp";
  operator: string;
  operand: ExpressionNode;
}

export interface AssignmentNode extends AstNodeBase {
  nodeType: "Assignment";
  target: VariableNode;
  value: ExpressionNode;
}

export interface LiteralNode extends AstNodeBase {
  nodeType: "Literal";
  literalType: "int" | "float" | "bool";
  value: number | boolean;
}

export interface VariableNode extends AstNodeBase {
  nodeType: "Variable";
  name: string;
}

export interface CallNode extends AstNodeBase {
  nodeType: "Call";
  callee: string;
  args: ExpressionNode[];
}

export type AstNode =
  | ProgramNode
  | DeclarationNode
  | ParameterNode
  | BlockNode
  | StatementNode
  | ExpressionNode;

// ----------------------------------------------------------------------------
// Semantic Analysis — Symbol Table
// ----------------------------------------------------------------------------

export type SymbolKind = "variable" | "function" | "parameter";

export interface SymbolEntry {
  /** Stable unique id within the whole program (for UI keys). */
  id: string;
  name: string;
  kind: SymbolKind;
  dataType: DataType;
  /** For functions: the list of parameter types. */
  paramTypes?: DataType[];
  /** For functions: the declared return type. */
  returnType?: DataType;
  /** 1-based line where the symbol was declared. */
  line: number;
  /** 1-based column where the symbol was declared. */
  column: number;
  /** Whether the variable has been initialized before being read. */
  initialized?: boolean;
  /** Whether the variable has been used (read) at least once. */
  used?: boolean;
}

export interface ScopeNode {
  /** Stable unique id. */
  id: string;
  /** Human readable name (e.g. "global", "function max", "block @line 4"). */
  name: string;
  /** Parent scope, null only for the global scope. */
  parentId: string | null;
  /** Depth in the scope tree (global = 0). */
  depth: number;
  /** Symbols declared directly in this scope. */
  symbols: SymbolEntry[];
  /** Child scopes, in declaration order. */
  children: ScopeNode[];
}

export interface SymbolTableResult {
  /** Root (global) scope. */
  root: ScopeNode;
  /** Flat list of all scopes (BFS) — handy for rendering. */
  scopes: ScopeNode[];
}

// ----------------------------------------------------------------------------
// Three Address Code
// ----------------------------------------------------------------------------

export interface TacInstruction {
  /** Stable id for UI keys. */
  id: number;
  /** Human-readable representation, e.g. `t1 = a + b`. */
  text: string;
  /** Optional comment showing what part of the source it came from. */
  comment?: string;
}

export interface TacResult {
  instructions: TacInstruction[];
  /** The name of the entry function, usually `main`. */
  entryFunction: string | null;
}
