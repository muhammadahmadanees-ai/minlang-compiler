// ============================================================================
// MiniLang++ Compiler — Syntax Analyzer (Recursive Descent Parser)
// ============================================================================
// Builds an Abstract Syntax Tree (AST) from the token stream produced by the
// lexical analyzer. The parser is a hand-written recursive-descent parser
// implementing the following context-free grammar for MiniLang++:
//
//   program        := declaration* EOF
//   declaration    := functionDecl | varDecl
//   functionDecl   := type IDENT "(" params? ")" block
//   varDecl        := type IDENT ("=" expression)? ";"
//   params         := param ("," param)*
//   param          := type IDENT
//   block          := "{" (varDecl | statement)* "}"
//   statement      := ifStmt | whileStmt | returnStmt | exprStmt | block
//   ifStmt         := "if" "(" expression ")" block ("else" block)?
//   whileStmt      := "while" "(" expression ")" block
//   returnStmt     := "return" expression? ";"
//   exprStmt       := expression ";"
//   expression     := assignment
//   assignment     := logicOr ("=" assignment)?
//   logicOr        := logicAnd ("||" logicAnd)*
//   logicAnd       := equality ("&&" equality)*
//   equality       := comparison (("==" | "!=") comparison)*
//   comparison     := addition (("<" | ">" | "<=" | ">=") addition)*
//   addition       := multiplication (("+" | "-") multiplication)*
//   multiplication := unary (("*" | "/" | "%") unary)*
//   unary          := ("!" | "-") unary | call
//   call           := primary ("(" args? ")")?
//   args           := expression ("," expression)*
//   primary        := INT_LITERAL | FLOAT_LITERAL | BOOL_LITERAL
//                   | IDENTIFIER | "(" expression ")"
//
// Error recovery: when an unexpected token is encountered the parser reports
// the error, synchronizes at the next likely statement / declaration boundary
// (a semicolon, a closing brace, or a statement-leading keyword) and keeps
// going. This lets a single run surface as many errors as possible.
// ============================================================================

import { TokenStream } from "./lexer";
import type {
  AstNode,
  AssignmentNode,
  BinaryOpNode,
  BlockNode,
  CallNode,
  CompileError,
  DataType,
  DeclarationNode,
  ExpressionNode,
  ExpressionStatementNode,
  FunctionDeclNode,
  IfStatementNode,
  LiteralNode,
  ParameterNode,
  ProgramNode,
  ReturnStatementNode,
  StatementNode,
  Token,
  UnaryOpNode,
  VarDeclNode,
  VariableNode,
  WhileStatementNode,
} from "./types";

export interface ParseResult {
  ast: ProgramNode | null;
  errors: CompileError[];
}

const TYPE_KEYWORDS = new Set<string>(["int", "float", "bool", "void"]);

export class Parser {
  private stream: TokenStream;
  private errors: CompileError[] = [];

  constructor(tokens: Token[]) {
    this.stream = new TokenStream(tokens);
  }

  parse(): ParseResult {
    const declarations: DeclarationNode[] = [];
    while (!this.stream.isAtEnd()) {
      try {
        if (this.checkTypeKeyword()) {
          const decl = this.declaration();
          if (decl) declarations.push(decl);
        } else {
          // At top level only declarations are allowed.
          const tok = this.stream.peek();
          this.error(
            tok,
            `Unexpected token '${tok.lexeme || "EOF"}' at top level. Expected a function or variable declaration starting with a type (int, float, bool, void).`,
          );
          this.synchronize();
        }
      } catch (err) {
        // ParseException — already recorded. Sync and continue.
        void err;
        this.synchronize();
      }
    }

    if (declarations.length === 0 && this.errors.length > 0) {
      return { ast: null, errors: this.errors };
    }

    const program: ProgramNode = {
      nodeType: "Program",
      declarations,
      line: declarations[0]?.line ?? 1,
      column: declarations[0]?.column ?? 1,
    };
    return { ast: program, errors: this.errors };
  }

  // ---- Declaration-level productions ------------------------------------

  private declaration(): DeclarationNode | null {
    const typeToken = this.stream.peek();
    const returnType = this.consumeType();

    const nameToken = this.stream.peek();
    if (!this.consume("IDENTIFIER", "Expected an identifier after type.")) {
      return null;
    }

    if (this.check("DELIMITER", "(")) {
      return this.functionDecl(returnType, nameToken.lexeme, typeToken);
    }
    // Otherwise this is a variable declaration.
    return this.varDeclRest(returnType, nameToken.lexeme, typeToken);
  }

  private functionDecl(
    returnType: DataType,
    name: string,
    startToken: Token,
  ): FunctionDeclNode {
    this.consume("DELIMITER", "Expected '(' after function name.", "(");
    const params: ParameterNode[] = [];
    if (!this.check("DELIMITER", ")")) {
      do {
        const paramTypeTok = this.stream.peek();
        const paramType = this.consumeType();
        const paramName = this.stream.peek();
        if (!this.consume("IDENTIFIER", "Expected parameter name.")) break;
        params.push({
          nodeType: "Parameter",
          paramType,
          name: paramName.lexeme,
          line: paramTypeTok.line,
          column: paramTypeTok.column,
        });
      } while (this.match("DELIMITER", ","));
    }
    this.consume("DELIMITER", "Expected ')' after parameter list.", ")");

    const body = this.block();
    return {
      nodeType: "FunctionDecl",
      returnType,
      name,
      params,
      body,
      line: startToken.line,
      column: startToken.column,
    };
  }

  private varDeclRest(
    varType: DataType,
    name: string,
    startToken: Token,
  ): VarDeclNode {
    let initializer: ExpressionNode | null = null;
    if (this.match("OPERATOR", "=")) {
      initializer = this.expression();
    }
    this.consume("DELIMITER", "Expected ';' after variable declaration.", ";");
    return {
      nodeType: "VarDecl",
      varType,
      name,
      initializer,
      line: startToken.line,
      column: startToken.column,
    };
  }

  private block(): BlockNode {
    const brace = this.stream.peek();
    this.consume("DELIMITER", "Expected '{' to start a block.", "{");
    const declarations: VarDeclNode[] = [];
    const statements: StatementNode[] = [];

    while (!this.check("DELIMITER", "}") && !this.stream.isAtEnd()) {
      try {
        if (this.checkTypeKeyword()) {
          // local variable declaration
          const startTok = this.stream.peek();
          const varType = this.consumeType();
          const nameTok = this.stream.peek();
          if (!this.consume("IDENTIFIER", "Expected variable name.")) break;
          // Local functions are not allowed — enforce "(" => varDecl only.
          if (this.check("DELIMITER", "(")) {
            this.error(
              this.stream.peek(),
              "Nested function declarations are not allowed in MiniLang++.",
            );
            this.synchronize();
            continue;
          }
          const decl = this.varDeclRest(varType, nameTok.lexeme, startTok);
          declarations.push(decl);
        } else {
          const stmt = this.statement();
          if (stmt) statements.push(stmt);
        }
      } catch (err) {
        void err;
        this.synchronize();
      }
    }

    this.consume("DELIMITER", "Expected '}' to close a block.", "}");
    return {
      nodeType: "Block",
      declarations,
      statements,
      line: brace.line,
      column: brace.column,
    };
  }

  private statement(): StatementNode | null {
    const tok = this.stream.peek();
    if (this.check("KEYWORD", "if")) return this.ifStatement();
    if (this.check("KEYWORD", "while")) return this.whileStatement();
    if (this.check("KEYWORD", "return")) return this.returnStatement();
    if (this.check("DELIMITER", "{")) return this.block();
    if (this.check("DELIMITER", ";")) {
      // empty statement
      this.stream.advance();
      return {
        nodeType: "ExpressionStatement",
        expression: {
          nodeType: "Literal",
          literalType: "int",
          value: 0,
          line: tok.line,
          column: tok.column,
        },
        line: tok.line,
        column: tok.column,
      };
    }
    return this.expressionStatement();
  }

  private ifStatement(): IfStatementNode {
    const kw = this.stream.advance();
    this.consume("DELIMITER", "Expected '(' after 'if'.", "(");
    const condition = this.expression();
    this.consume("DELIMITER", "Expected ')' after if condition.", ")");
    const thenBranch = this.block();
    let elseBranch: BlockNode | null = null;
    if (this.match("KEYWORD", "else")) {
      elseBranch = this.block();
    }
    return {
      nodeType: "If",
      condition,
      thenBranch,
      elseBranch,
      line: kw.line,
      column: kw.column,
    };
  }

  private whileStatement(): WhileStatementNode {
    const kw = this.stream.advance();
    this.consume("DELIMITER", "Expected '(' after 'while'.", "(");
    const condition = this.expression();
    this.consume("DELIMITER", "Expected ')' after while condition.", ")");
    const body = this.block();
    return {
      nodeType: "While",
      condition,
      body,
      line: kw.line,
      column: kw.column,
    };
  }

  private returnStatement(): ReturnStatementNode {
    const kw = this.stream.advance();
    let value: ExpressionNode | null = null;
    if (!this.check("DELIMITER", ";")) {
      value = this.expression();
    }
    this.consume("DELIMITER", "Expected ';' after return statement.", ";");
    return {
      nodeType: "Return",
      value,
      line: kw.line,
      column: kw.column,
    };
  }

  private expressionStatement(): ExpressionStatementNode {
    const tok = this.stream.peek();
    const expression = this.expression();
    this.consume("DELIMITER", "Expected ';' after expression.", ";");
    return {
      nodeType: "ExpressionStatement",
      expression,
      line: tok.line,
      column: tok.column,
    };
  }

  // ---- Expression productions (precedence climbing) ---------------------

  private expression(): ExpressionNode {
    return this.assignment();
  }

  private assignment(): ExpressionNode {
    const left = this.logicOr();
    if (this.check("OPERATOR", "=")) {
      const op = this.stream.advance();
      const value = this.assignment();
      if (left.nodeType !== "Variable") {
        this.error(
          op,
          "Invalid assignment target — can only assign to a simple identifier.",
        );
      }
      const target = left as VariableNode;
      return {
        nodeType: "Assignment",
        target,
        value,
        line: target.line,
        column: target.column,
      } satisfies AssignmentNode;
    }
    return left;
  }

  private logicOr(): ExpressionNode {
    let left = this.logicAnd();
    while (this.check("OPERATOR", "||")) {
      const op = this.stream.advance();
      const right = this.logicAnd();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private logicAnd(): ExpressionNode {
    let left = this.equality();
    while (this.check("OPERATOR", "&&")) {
      const op = this.stream.advance();
      const right = this.equality();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private equality(): ExpressionNode {
    let left = this.comparison();
    while (this.check("OPERATOR", "==") || this.check("OPERATOR", "!=")) {
      const op = this.stream.advance();
      const right = this.comparison();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private comparison(): ExpressionNode {
    let left = this.addition();
    while (
      this.check("OPERATOR", "<") ||
      this.check("OPERATOR", ">") ||
      this.check("OPERATOR", "<=") ||
      this.check("OPERATOR", ">=")
    ) {
      const op = this.stream.advance();
      const right = this.addition();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private addition(): ExpressionNode {
    let left = this.multiplication();
    while (this.check("OPERATOR", "+") || this.check("OPERATOR", "-")) {
      const op = this.stream.advance();
      const right = this.multiplication();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private multiplication(): ExpressionNode {
    let left = this.unary();
    while (
      this.check("OPERATOR", "*") ||
      this.check("OPERATOR", "/") ||
      this.check("OPERATOR", "%")
    ) {
      const op = this.stream.advance();
      const right = this.unary();
      left = this.binary(op, left, right);
    }
    return left;
  }

  private unary(): ExpressionNode {
    if (this.check("OPERATOR", "!") || this.check("OPERATOR", "-")) {
      const op = this.stream.advance();
      const operand = this.unary();
      return {
        nodeType: "UnaryOp",
        operator: op.lexeme,
        operand,
        line: op.line,
        column: op.column,
      } satisfies UnaryOpNode;
    }
    return this.call();
  }

  private call(): ExpressionNode {
    const expr = this.primary();
    // Only bare identifiers may be called as functions.
    if (expr.nodeType === "Variable" && this.check("DELIMITER", "(")) {
      const openParen = this.stream.advance();
      const args: ExpressionNode[] = [];
      if (!this.check("DELIMITER", ")")) {
        do {
          args.push(this.expression());
        } while (this.match("DELIMITER", ","));
      }
      this.consume("DELIMITER", "Expected ')' after arguments.", ")");
      return {
        nodeType: "Call",
        callee: (expr as VariableNode).name,
        args,
        line: openParen.line,
        column: openParen.column,
      } satisfies CallNode;
    }
    // Calling a non-identifier is a syntax error.
    if (this.check("DELIMITER", "(")) {
      this.error(this.stream.peek(), "Only function names may be called.");
      this.synchronize();
    }
    return expr;
  }

  private primary(): ExpressionNode {
    const tok = this.stream.peek();

    if (this.check("INT_LITERAL")) {
      this.stream.advance();
      return this.literal(tok, "int", tok.literal as number);
    }
    if (this.check("FLOAT_LITERAL")) {
      this.stream.advance();
      return this.literal(tok, "float", tok.literal as number);
    }
    if (this.check("KEYWORD", "true") || this.check("KEYWORD", "false")) {
      this.stream.advance();
      return this.literal(tok, "bool", tok.literal as boolean);
    }
    if (this.check("IDENTIFIER")) {
      this.stream.advance();
      return {
        nodeType: "Variable",
        name: tok.lexeme,
        line: tok.line,
        column: tok.column,
      } satisfies VariableNode;
    }
    if (this.match("DELIMITER", "(")) {
      const expr = this.expression();
      this.consume("DELIMITER", "Expected ')' after expression.", ")");
      return expr;
    }

    this.error(
      tok,
      `Unexpected token '${tok.lexeme || "end of file"}'. Expected a literal, an identifier, or '('.`,
    );
    // Return a placeholder so parsing can continue.
    this.stream.advance();
    return this.literal(tok, "int", 0);
  }

  // ---- Helpers ----------------------------------------------------------

  private checkTypeKeyword(): boolean {
    return (
      this.stream.check("KEYWORD") &&
      TYPE_KEYWORDS.has(this.stream.peek().lexeme)
    );
  }

  private consumeType(): DataType {
    const tok = this.stream.peek();
    if (!this.checkTypeKeyword()) {
      this.error(tok, "Expected a type keyword (int, float, bool, void).");
      return "error";
    }
    this.stream.advance();
    return tok.lexeme as DataType;
  }

  private binary(
    op: Token,
    left: ExpressionNode,
    right: ExpressionNode,
  ): BinaryOpNode {
    return {
      nodeType: "BinaryOp",
      operator: op.lexeme,
      left,
      right,
      line: op.line,
      column: op.column,
    };
  }

  private literal(
    tok: Token,
    literalType: "int" | "float" | "bool",
    value: number | boolean,
  ): LiteralNode {
    return {
      nodeType: "Literal",
      literalType,
      value,
      line: tok.line,
      column: tok.column,
    };
  }

  // ---- Error handling & recovery ---------------------------------------

  private error(token: Token, message: string): void {
    this.errors.push({
      severity: "error",
      message,
      line: token.line,
      column: token.column,
      phase: "syntax",
    });
  }

  private consume(type: Token["type"], message: string, lexeme?: string): boolean {
    if (this.check(type, lexeme)) {
      this.stream.advance();
      return true;
    }
    this.error(this.stream.peek(), message);
    return false;
  }

  private check(type: Token["type"], lexeme?: string): boolean {
    return this.stream.check(type, lexeme);
  }

  private match(type: Token["type"], lexeme?: string): boolean {
    return this.stream.match(type, lexeme);
  }

  /**
   * Panic-mode recovery. Skip tokens until we reach a likely boundary where
   * parsing can resume safely: a semicolon, a closing brace (and then keep
   * going), or a keyword that starts a fresh statement / declaration.
   */
  private synchronize(): void {
    this.stream.advance();
    while (!this.stream.isAtEnd()) {
      if (this.check("DELIMITER", ";")) {
        this.stream.advance();
        return;
      }
      if (this.check("DELIMITER", "}")) {
        return;
      }
      const tok = this.stream.peek();
      if (
        tok.type === "KEYWORD" &&
        (tok.lexeme === "int" ||
          tok.lexeme === "float" ||
          tok.lexeme === "bool" ||
          tok.lexeme === "void" ||
          tok.lexeme === "if" ||
          tok.lexeme === "else" ||
          tok.lexeme === "while" ||
          tok.lexeme === "return")
      ) {
        return;
      }
      this.stream.advance();
    }
  }
}

export type { AstNode };
