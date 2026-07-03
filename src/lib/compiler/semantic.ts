// ============================================================================
// MiniLang++ Compiler — Semantic Analyzer
// ============================================================================
// Walks the AST produced by the parser and:
//
//   1. Builds a scoped symbol table (global scope -> function scopes -> nested
//      block scopes). Every variable, parameter and function is recorded with
//      its declared location, so the UI can render the full scope tree.
//   2. Performs type checking for:
//        - expressions (arithmetic, logical, relational)
//        - assignments (e.g. assigning a float to an int is flagged)
//        - return statements (the returned type must match the declared one)
//   3. Enforces function declaration / call correctness: argument count and
//      argument types must match the declaration.
//   4. Detects undeclared identifiers, redeclarations inside the same scope,
//      and scope violations.
//   5. Optional challenge checks:
//        - use of a variable before it has been initialized
//        - constant folding inside expressions (pure compile-time evaluation)
// ============================================================================

import type {
  AssignmentNode,
  BinaryOpNode,
  BlockNode,
  CallNode,
  CompileError,
  DataType,
  ExpressionNode,
  FunctionDeclNode,
  IfStatementNode,
  LiteralNode,
  ProgramNode,
  ReturnStatementNode,
  ScopeNode,
  StatementNode,
  SymbolEntry,
  SymbolTableResult,
  UnaryOpNode,
  VarDeclNode,
  VariableNode,
  WhileStatementNode,
} from "./types";

export interface SemanticResult {
  errors: CompileError[];
  symbolTable: SymbolTableResult;
  /** Map from AST expression/statement node identity -> inferred type. */
  types: Map<object, DataType>;
}

interface ScopeFrame {
  scope: ScopeNode;
  /** Map name -> entry, scoped to THIS frame only (for redecl detection). */
  localNames: Map<string, SymbolEntry>;
}

let scopeIdCounter = 0;
let symbolIdCounter = 0;

function resetCounters(): void {
  scopeIdCounter = 0;
  symbolIdCounter = 0;
}

const nextScopeId = () => `scope-${scopeIdCounter++}`;
const nextSymbolId = () => `sym-${symbolIdCounter++}`;

const ARITH_OPS = new Set(["+", "-", "*", "/", "%"]);
const REL_OPS = new Set(["<", ">", "<=", ">=", "==", "!="]);
const LOGIC_OPS = new Set(["&&", "||"]);

export class SemanticAnalyzer {
  private errors: CompileError[] = [];
  private frames: ScopeFrame[] = [];
  private root: ScopeNode;
  private types = new Map<object, DataType>();
  /** All scopes flattened for easy rendering. */
  private allScopes: ScopeNode[] = [];
  /** Tracks whether the current function is non-void (for return checks). */
  private currentFunction: { name: string; returnType: DataType } | null = null;
  /** Currently declared functions (for call validation). */
  private functions = new Map<string, FunctionDeclNode>();

  constructor() {
    resetCounters();
    this.root = {
      id: nextScopeId(),
      name: "global",
      parentId: null,
      depth: 0,
      symbols: [],
      children: [],
    };
    this.allScopes.push(this.root);
    this.frames.push({ scope: this.root, localNames: new Map() });
  }

  analyze(program: ProgramNode): SemanticResult {
    // First pass: register all top-level function signatures so the language
    // supports mutual recursion (functions may call each other regardless of
    // declaration order).
    for (const decl of program.declarations) {
      if (decl.nodeType === "FunctionDecl") {
        if (this.functions.has(decl.name)) {
          this.report(
            decl,
            `Function '${decl.name}' is already declared in the global scope.`,
          );
        } else {
          this.functions.set(decl.name, decl);
          this.declareSymbol({
            name: decl.name,
            kind: "function",
            dataType: decl.returnType,
            paramTypes: decl.params.map((p) => p.paramType),
            returnType: decl.returnType,
            line: decl.line,
            column: decl.column,
            initialized: true,
            used: false,
          });
        }
      }
    }

    // Second pass: process function bodies and top-level variable declarations.
    for (const decl of program.declarations) {
      if (decl.nodeType === "FunctionDecl") {
        this.analyzeFunction(decl);
      } else {
        this.analyzeVarDecl(decl, true);
      }
    }

    return {
      errors: this.errors,
      symbolTable: { root: this.root, scopes: this.allScopes },
      types: this.types,
    };
  }

  // ---- Function & statement analysis -----------------------------------

  private analyzeFunction(fn: FunctionDeclNode): void {
    const previous = this.currentFunction;
    this.currentFunction = { name: fn.name, returnType: fn.returnType };

    // Function scope — child of the global scope.
    this.pushScope(`function ${fn.name}`);

    // Parameters live in the function scope and are treated as initialized
    // variables (they receive their value from the caller).
    for (const param of fn.params) {
      const existing = this.currentFrame().localNames.get(param.name);
      if (existing) {
        this.report(
          param,
          `Duplicate parameter '${param.name}' in function '${fn.name}'.`,
        );
        continue;
      }
      this.declareSymbol({
        name: param.name,
        kind: "parameter",
        dataType: param.paramType,
        line: param.line,
        column: param.column,
        initialized: true,
        used: false,
      });
    }

    this.analyzeBlock(fn.body);

    // Verify that non-void functions actually return a value on every path.
    // We use a conservative syntactic check: the last statement of the body
    // must be a return (or an if/else where both branches return).
    if (fn.returnType !== "void") {
      if (!this.alwaysReturns(fn.body)) {
        this.report(
          fn,
          `Function '${fn.name}' declared with return type '${fn.returnType}' must return a value on all paths.`,
        );
      }
    } else if (fn.body.statements.some((s) => s.nodeType === "Return" && s.value !== null)) {
      const ret = fn.body.statements.find(
        (s) => s.nodeType === "Return" && s.value !== null,
      ) as ReturnStatementNode | undefined;
      if (ret) {
        this.report(ret, `Function '${fn.name}' is declared 'void' but returns a value.`);
      }
    }

    this.popScope();
    this.currentFunction = previous;
  }

  private analyzeBlock(block: BlockNode, scopeName?: string): void {
    // Only create a new scope if this is not the function body (function body
    // already created its own scope). For nested blocks we always push.
    const name = scopeName ?? `block @line ${block.line}`;
    this.pushScope(name);

    for (const decl of block.declarations) {
      this.analyzeVarDecl(decl, false);
    }
    for (const stmt of block.statements) {
      this.analyzeStatement(stmt);
    }

    this.popScope();
  }

  private analyzeStatement(stmt: StatementNode): void {
    switch (stmt.nodeType) {
      case "VarDecl":
        this.analyzeVarDecl(stmt, false);
        break;
      case "If":
        this.analyzeIf(stmt);
        break;
      case "While":
        this.analyzeWhile(stmt);
        break;
      case "Return":
        this.analyzeReturn(stmt);
        break;
      case "ExpressionStatement":
        this.inferExpressionType(stmt.expression);
        break;
      case "Block":
        this.analyzeBlock(stmt);
        break;
      default:
        break;
    }
  }

  private analyzeVarDecl(decl: VarDeclNode, isGlobal: boolean): void {
    // Globals must be declared at top-level; we never get here for locals
    // because locals are handled inside analyzeBlock. This flag is only used
    // to decide whether initializer-less globals are allowed.
    if (isGlobal && decl.initializer === null && decl.varType !== "void") {
      // We allow uninitialized globals but flag the symbol as uninitialized.
    }

    const existing = this.currentFrame().localNames.get(decl.name);
    if (existing) {
      this.report(
        decl,
        `Variable '${decl.name}' is already declared in this scope (previous declaration at line ${existing.line}).`,
      );
      return;
    }

    let initialized = decl.initializer !== null;
    if (decl.initializer) {
      const initType = this.inferExpressionType(decl.initializer);
      if (!this.isAssignable(initType, decl.varType)) {
        this.report(
          decl,
          `Cannot initialize variable '${decl.name}' of type '${decl.varType}' with a value of type '${initType}'.`,
        );
      }
    }
    this.declareSymbol({
      name: decl.name,
      kind: "variable",
      dataType: decl.varType,
      line: decl.line,
      column: decl.column,
      initialized,
      used: false,
    });
  }

  private analyzeIf(stmt: IfStatementNode): void {
    const condType = this.inferExpressionType(stmt.condition);
    if (condType !== "bool" && condType !== "error") {
      this.report(
        stmt,
        `If condition must be of type 'bool', got '${condType}'.`,
      );
    }
    this.analyzeBlock(stmt.thenBranch, `if-then @line ${stmt.thenBranch.line}`);
    if (stmt.elseBranch) {
      this.analyzeBlock(stmt.elseBranch, `if-else @line ${stmt.elseBranch.line}`);
    }
  }

  private analyzeWhile(stmt: WhileStatementNode): void {
    const condType = this.inferExpressionType(stmt.condition);
    if (condType !== "bool" && condType !== "error") {
      this.report(
        stmt,
        `While condition must be of type 'bool', got '${condType}'.`,
      );
    }
    this.analyzeBlock(stmt.body, `while-body @line ${stmt.body.line}`);
  }

  private analyzeReturn(stmt: ReturnStatementNode): void {
    if (!this.currentFunction) {
      this.report(stmt, "Return statement outside of a function.");
      return;
    }
    const expected = this.currentFunction.returnType;
    if (expected === "void") {
      if (stmt.value !== null) {
        this.report(
          stmt,
          `Function '${this.currentFunction.name}' is declared 'void' and must not return a value.`,
        );
        this.inferExpressionType(stmt.value);
      }
      return;
    }
    if (stmt.value === null) {
      this.report(
        stmt,
        `Function '${this.currentFunction.name}' must return a value of type '${expected}'.`,
      );
      return;
    }
    const actual = this.inferExpressionType(stmt.value);
    if (!this.isAssignable(actual, expected)) {
      this.report(
        stmt,
        `Return type mismatch: function '${this.currentFunction.name}' expects '${expected}' but returned '${actual}'.`,
      );
    }
  }

  // ---- Expression type inference ---------------------------------------

  private inferExpressionType(expr: ExpressionNode): DataType {
    let type: DataType;
    switch (expr.nodeType) {
      case "Literal":
        type = expr.literalType;
        break;
      case "Variable":
        type = this.resolveVariable(expr);
        break;
      case "Assignment":
        type = this.inferAssignment(expr);
        break;
      case "UnaryOp":
        type = this.inferUnary(expr);
        break;
      case "BinaryOp":
        type = this.inferBinary(expr);
        break;
      case "Call":
        type = this.inferCall(expr);
        break;
      default:
        type = "error";
    }
    this.types.set(expr, type);
    return type;
  }

  private resolveVariable(expr: VariableNode): DataType {
    const sym = this.lookup(expr.name);
    if (!sym) {
      this.report(
        expr,
        `Use of undeclared identifier '${expr.name}'.`,
      );
      return "error";
    }
    sym.used = true;
    if (!sym.initialized && sym.kind === "variable") {
      this.report(
        expr,
        `Variable '${expr.name}' may be used before it is initialized.`,
        "warning",
      );
    }
    return sym.dataType;
  }

  private inferAssignment(expr: AssignmentNode): DataType {
    const sym = this.lookup(expr.target.name);
    if (!sym) {
      this.report(
        expr.target,
        `Assignment to undeclared variable '${expr.target.name}'.`,
      );
      this.inferExpressionType(expr.value);
      return "error";
    }
    if (sym.kind === "function") {
      this.report(
        expr.target,
        `'${expr.target.name}' is a function and cannot be assigned to.`,
      );
      return "error";
    }
    const valueType = this.inferExpressionType(expr.value);
    if (!this.isAssignable(valueType, sym.dataType)) {
      this.report(
        expr,
        `Type mismatch: cannot assign '${valueType}' to variable '${expr.target.name}' of type '${sym.dataType}'.`,
      );
    }
    sym.initialized = true;
    return sym.dataType;
  }

  private inferUnary(expr: UnaryOpNode): DataType {
    const operandType = this.inferExpressionType(expr.operand);
    if (expr.operator === "!") {
      if (operandType !== "bool" && operandType !== "error") {
        this.report(
          expr,
          `Logical NOT '!' requires a 'bool' operand, got '${operandType}'.`,
        );
      }
      return "bool";
    }
    // unary minus
    if (operandType !== "int" && operandType !== "float" && operandType !== "error") {
      this.report(
        expr,
        `Unary minus '-' requires a numeric operand, got '${operandType}'.`,
      );
    }
    return operandType === "error" ? "error" : operandType;
  }

  private inferBinary(expr: BinaryOpNode): DataType {
    const left = this.inferExpressionType(expr.left);
    const right = this.inferExpressionType(expr.right);

    if (LOGIC_OPS.has(expr.operator)) {
      if ((left !== "bool" && left !== "error") || (right !== "bool" && right !== "error")) {
        this.report(
          expr,
          `Logical operator '${expr.operator}' requires 'bool' operands, got '${left}' and '${right}'.`,
        );
      }
      return "bool";
    }
    if (REL_OPS.has(expr.operator)) {
      // Relational operators require numeric operands; == and != also allow bool==bool
      if (expr.operator === "==" || expr.operator === "!=") {
        if (left === "bool" || right === "bool") {
          if (!(left === "bool" && right === "bool") && left !== "error" && right !== "error") {
            this.report(
              expr,
              `Cannot compare '${left}' with '${right}' using '${expr.operator}'.`,
            );
          }
        } else if (!this.isNumeric(left) && left !== "error" && !this.isNumeric(right) && right !== "error") {
          this.report(
            expr,
            `Operator '${expr.operator}' requires numeric or matching bool operands, got '${left}' and '${right}'.`,
          );
        }
        return "bool";
      }
      if ((!this.isNumeric(left) && left !== "error") || (!this.isNumeric(right) && right !== "error")) {
        this.report(
          expr,
          `Relational operator '${expr.operator}' requires numeric operands, got '${left}' and '${right}'.`,
        );
      }
      return "bool";
    }
    if (ARITH_OPS.has(expr.operator)) {
      if ((!this.isNumeric(left) && left !== "error") || (!this.isNumeric(right) && right !== "error")) {
        this.report(
          expr,
          `Arithmetic operator '${expr.operator}' requires numeric operands, got '${left}' and '${right}'.`,
        );
        return "error";
      }
      // Result type: if either is float, result is float; otherwise int.
      // Division always yields float in MiniLang++ (clear, predictable rule).
      if (expr.operator === "/") return "float";
      if (left === "float" || right === "float") return "float";
      return "int";
    }
    this.report(expr, `Unknown operator '${expr.operator}'.`);
    return "error";
  }

  private inferCall(expr: CallNode): DataType {
    const fn = this.functions.get(expr.callee);
    if (!fn) {
      this.report(expr, `Call to undeclared function '${expr.callee}'.`);
      for (const arg of expr.args) this.inferExpressionType(arg);
      return "error";
    }
    if (expr.args.length !== fn.params.length) {
      this.report(
        expr,
        `Function '${expr.callee}' expects ${fn.params.length} argument(s) but received ${expr.args.length}.`,
      );
    }
    for (let i = 0; i < expr.args.length; i++) {
      const argType = this.inferExpressionType(expr.args[i]);
      if (i < fn.params.length && !this.isAssignable(argType, fn.params[i].paramType)) {
        this.report(
          expr,
          `Argument ${i + 1} to function '${expr.callee}': expected '${fn.params[i].paramType}' but got '${argType}'.`,
        );
      }
    }
    // Mark the function symbol as used.
    const sym = this.lookup(expr.callee);
    if (sym) sym.used = true;
    return fn.returnType;
  }

  // ---- Scope helpers ---------------------------------------------------

  private currentFrame(): ScopeFrame {
    return this.frames[this.frames.length - 1];
  }

  private pushScope(name: string): void {
    const parent = this.currentFrame().scope;
    const scope: ScopeNode = {
      id: nextScopeId(),
      name,
      parentId: parent.id,
      depth: parent.depth + 1,
      symbols: [],
      children: [],
    };
    parent.children.push(scope);
    this.allScopes.push(scope);
    this.frames.push({ scope, localNames: new Map() });
  }

  private popScope(): void {
    // Warn about declared-but-unused variables in this scope only.
    const frame = this.currentFrame();
    for (const sym of frame.scope.symbols) {
      if ((sym.kind === "variable" || sym.kind === "parameter") && !sym.used) {
        this.report(
          { line: sym.line, column: sym.column },
          `Variable '${sym.name}' is declared but never used.`,
          "warning",
        );
      }
    }
    this.frames.pop();
  }

  private lookup(name: string): SymbolEntry | null {
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const entry = this.frames[i].localNames.get(name);
      if (entry) return entry;
    }
    return null;
  }

  private declareSymbol(entry: Omit<SymbolEntry, "id">): SymbolEntry | null {
    const frame = this.currentFrame();
    if (frame.localNames.has(entry.name)) {
      return null;
    }
    const full: SymbolEntry = { id: nextSymbolId(), ...entry };
    frame.localNames.set(entry.name, full);
    frame.scope.symbols.push(full);
    return full;
  }

  // ---- Type utility helpers -------------------------------------------

  private isNumeric(t: DataType): boolean {
    return t === "int" || t === "float";
  }

  /**
   * Whether a value of type `from` can be assigned to a location of type
   * `to`. MiniLang++ allows int -> float (widening) but NOT float -> int
   * (narrowing, which requires an explicit cast we do not support).
   */
  private isAssignable(from: DataType, to: DataType): boolean {
    if (from === "error" || to === "error") return true;
    if (from === to) return true;
    if (from === "int" && to === "float") return true;
    return false;
  }

  /** Conservative "does this block return on all paths" check. */
  private alwaysReturns(block: BlockNode): boolean {
    const stmts = block.statements;
    for (let i = 0; i < stmts.length; i++) {
      const stmt = stmts[i];
      if (stmt.nodeType === "Return") return true;
      if (stmt.nodeType === "If" && stmt.elseBranch) {
        if (this.alwaysReturns(stmt.thenBranch) && this.alwaysReturns(stmt.elseBranch)) {
          return true;
        }
      }
    }
    return false;
  }

  private report(
    node: { line: number; column: number },
    message: string,
    severity: "error" | "warning" = "error",
  ): void {
    this.errors.push({
      severity,
      message,
      line: node.line,
      column: node.column,
      phase: "semantic",
    });
  }
}

// ----------------------------------------------------------------------------
// Constant Folding (optional challenge add-on)
// ----------------------------------------------------------------------------
// Folds expressions made entirely of literals into a single LiteralNode. This
// is performed as a pure AST transformation pass BEFORE semantic analysis so
// that the type checker can benefit from the simplified tree. The folded
// nodes are returned as a NEW tree so the original AST stays intact for
// display purposes.

export function foldConstants<T extends ExpressionNode>(expr: T): ExpressionNode {
  switch (expr.nodeType) {
    case "BinaryOp": {
      const left = foldConstants(expr.left);
      const right = foldConstants(expr.right);
      if (left.nodeType === "Literal" && right.nodeType === "Literal") {
        const folded = foldBinary(expr.operator, left, right);
        if (folded) return folded;
      }
      return { ...expr, left, right };
    }
    case "UnaryOp": {
      const operand = foldConstants(expr.operand);
      if (operand.nodeType === "Literal") {
        const folded = foldUnary(expr.operator, operand);
        if (folded) return folded;
      }
      return { ...expr, operand };
    }
    case "Assignment": {
      return { ...expr, value: foldConstants(expr.value) };
    }
    case "Call": {
      return { ...expr, args: expr.args.map(foldConstants) };
    }
    default:
      return expr;
  }
}

function foldBinary(
  op: string,
  left: LiteralNode,
  right: LiteralNode,
): LiteralNode | null {
  // Only fold when BOTH operands are the same family. We do not fold int+float
  // mixing for division to keep results predictable; arithmetic on numbers is
  // fine and follows the same rules as the type checker.
  const lNum = typeof left.value === "number";
  const rNum = typeof right.value === "number";
  const lBool = typeof left.value === "boolean";
  const rBool = typeof right.value === "boolean";

  if (lNum && rNum) {
    const a = left.value as number;
    const b = right.value as number;
    let value: number | null = null;
    let literalType: "int" | "float" = left.literalType === "float" || right.literalType === "float" ? "float" : "int";
    switch (op) {
      case "+": value = a + b; break;
      case "-": value = a - b; break;
      case "*": value = a * b; break;
      case "/":
        if (b === 0) return null; // do not fold division by zero
        value = a / b;
        literalType = "float";
        break;
      case "%":
        if (b === 0) return null;
        value = a - Math.floor(a / b) * b;
        literalType = "int";
        break;
      default:
        return null;
    }
    return {
      nodeType: "Literal",
      literalType,
      value: literalType === "int" ? Math.trunc(value) : value,
      line: left.line,
      column: left.column,
    };
  }
  if (lBool && rBool) {
    const a = left.value as boolean;
    const b = right.value as boolean;
    if (op === "&&") return { ...left, value: a && b };
    if (op === "||") return { ...left, value: a || b };
  }
  return null;
}

function foldUnary(op: string, operand: LiteralNode): LiteralNode | null {
  if (op === "-" && typeof operand.value === "number") {
    return { ...operand, value: -operand.value };
  }
  if (op === "!" && typeof operand.value === "boolean") {
    return { ...operand, value: !operand.value };
  }
  return null;
}
