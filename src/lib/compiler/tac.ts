// ============================================================================
// MiniLang++ Compiler — Three Address Code (TAC) Generator
// ----------------------------------------------------------------------------
// Produces a flat list of three-address instructions from the AST. Each
// instruction has at most one operator and at most three addresses (two
// sources + one destination). Temporaries are named t1, t2, ... and labels
// are named L1, L2, ... Function calls produce `param x` lines followed by
// `t = call f, n`.
// ============================================================================

import type {
  AssignmentNode,
  BinaryOpNode,
  BlockNode,
  CallNode,
  ExpressionNode,
  FunctionDeclNode,
  LiteralNode,
  ProgramNode,
  StatementNode,
  TacInstruction,
  TacResult,
  UnaryOpNode,
  VariableNode,
} from "./types";

export function generateTAC(program: ProgramNode): TacResult {
  const gen = new TacGenerator();
  for (const decl of program.declarations) {
    if (decl.nodeType === "FunctionDecl") {
      gen.emitFunction(decl);
    }
  }
  return {
    instructions: gen.instructions,
    entryFunction: gen.hasMain ? "main" : null,
  };
}

class TacGenerator {
  instructions: TacInstruction[] = [];
  private tempCounter = 0;
  private labelCounter = 0;
  hasMain = false;

  private nextTemp(): string {
    this.tempCounter += 1;
    return `t${this.tempCounter}`;
  }

  private nextLabel(): string {
    this.labelCounter += 1;
    return `L${this.labelCounter}`;
  }

  private emit(text: string, comment?: string): void {
    this.instructions.push({
      id: this.instructions.length + 1,
      text,
      comment,
    });
  }

  private emitLabel(label: string, comment?: string): void {
    this.emit(`${label}:`, comment);
  }

  emitFunction(fn: FunctionDeclNode): void {
    if (fn.name === "main") this.hasMain = true;
    const params = fn.params.map((p) => p.name).join(", ");
    this.emit(`func ${fn.name}(${params})`, `return ${fn.returnType}`);
    for (const stmt of fn.body.declarations) {
      this.emitVarDecl(stmt);
    }
    for (const stmt of fn.body.statements) {
      this.emitStatement(stmt);
    }
    // Ensure every function ends with an explicit return for clarity.
    this.emit(`end ${fn.name}`);
  }

  private emitVarDecl(decl: { nodeType: "VarDecl"; name: string; initializer: ExpressionNode | null; varType: string }): void {
    if (decl.initializer) {
      const value = this.emitExpression(decl.initializer);
      this.emit(`${decl.name} = ${value}`, `decl ${decl.varType}`);
    } else {
      this.emit(`${decl.name} = 0`, `decl ${decl.varType} (uninitialized)`);
    }
  }

  private emitStatement(stmt: StatementNode): void {
    switch (stmt.nodeType) {
      case "VarDecl":
        this.emitVarDecl(stmt);
        break;
      case "ExpressionStatement":
        this.emitExpression(stmt.expression);
        break;
      case "Return": {
        if (stmt.value) {
          const v = this.emitExpression(stmt.value);
          this.emit(`return ${v}`);
        } else {
          this.emit(`return`);
        }
        break;
      }
      case "If": {
        const cond = this.emitExpression(stmt.condition);
        const elseLabel = this.nextLabel();
        const endLabel = this.nextLabel();
        this.emit(`ifFalse ${cond} goto ${elseLabel}`);
        this.emitBlock(stmt.thenBranch);
        this.emit(`goto ${endLabel}`);
        this.emitLabel(elseLabel, "else");
        if (stmt.elseBranch) this.emitBlock(stmt.elseBranch);
        this.emitLabel(endLabel, "end if");
        break;
      }
      case "While": {
        const startLabel = this.nextLabel();
        const endLabel = this.nextLabel();
        this.emitLabel(startLabel, "while");
        const cond = this.emitExpression(stmt.condition);
        this.emit(`ifFalse ${cond} goto ${endLabel}`);
        this.emitBlock(stmt.body);
        this.emit(`goto ${startLabel}`);
        this.emitLabel(endLabel, "end while");
        break;
      }
      case "Block":
        this.emitBlock(stmt);
        break;
      default:
        break;
    }
  }

  private emitBlock(block: BlockNode): void {
    for (const decl of block.declarations) this.emitVarDecl(decl);
    for (const stmt of block.statements) this.emitStatement(stmt);
  }

  /**
   * Emits the instructions needed to compute an expression and returns the
   * name of the temporary / variable / literal that holds the result.
   */
  private emitExpression(expr: ExpressionNode): string {
    switch (expr.nodeType) {
      case "Literal":
        return String(expr.value);
      case "Variable":
        return expr.name;
      case "Assignment": {
        const value = this.emitExpression(expr.value);
        this.emit(`${expr.target.name} = ${value}`);
        return expr.target.name;
      }
      case "UnaryOp": {
        const operand = this.emitExpression(expr.operand);
        const temp = this.nextTemp();
        this.emit(`${temp} = ${expr.operator}${operand}`);
        return temp;
      }
      case "BinaryOp": {
        const left = this.emitExpression(expr.left);
        const right = this.emitExpression(expr.right);
        const temp = this.nextTemp();
        this.emit(`${temp} = ${left} ${expr.operator} ${right}`);
        return temp;
      }
      case "Call": {
        // Evaluate and push arguments left to right.
        const argTemps = expr.args.map((a) => this.emitExpression(a));
        for (const arg of argTemps) this.emit(`param ${arg}`);
        const temp = this.nextTemp();
        this.emit(`${temp} = call ${expr.callee}, ${argTemps.length}`);
        return temp;
      }
      default:
        return "0";
    }
  }
}

// Re-export the AST node types that callers might want to peek at.
export type {
  AssignmentNode,
  BinaryOpNode,
  CallNode,
  LiteralNode,
  UnaryOpNode,
  VariableNode,
};
