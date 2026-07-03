"use client";

// ============================================================================
// AstPanel — renders the Abstract Syntax Tree as an indented, expandable tree.
// Each node shows its node type, the relevant attributes (operator, value,
// type, name, …) and the source position. The tree is fully collapsible.
// ============================================================================

import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChevronRight, ChevronDown } from "lucide-react";
import type {
  AstNode,
  AssignmentNode,
  BinaryOpNode,
  BlockNode,
  CallNode,
  ExpressionNode,
  FunctionDeclNode,
  IfStatementNode,
  LiteralNode,
  ParameterNode,
  ProgramNode,
  ReturnStatementNode,
  StatementNode,
  UnaryOpNode,
  VarDeclNode,
  VariableNode,
  WhileStatementNode,
  ExpressionStatementNode,
} from "@/lib/compiler/types";

interface AstPanelProps {
  ast: ProgramNode | null;
}

interface AstNodeProps {
  node: AstNode;
  depth: number;
}

// A typed list of "fields" to render under each node, so the rendering stays
// consistent and type-safe.
function fieldsFor(node: AstNode): { label: string; value: string }[] {
  switch (node.nodeType) {
    case "Program":
      return [{ label: "declarations", value: String(node.declarations.length) }];
    case "FunctionDecl":
      return [
        { label: "name", value: node.name },
        { label: "returnType", value: node.returnType },
        { label: "params", value: String(node.params.length) },
      ];
    case "Parameter":
      return [
        { label: "name", value: node.name },
        { label: "type", value: node.paramType },
      ];
    case "VarDecl":
      return [
        { label: "name", value: node.name },
        { label: "type", value: node.varType },
        { label: "initializer", value: node.initializer ? "(expr)" : "—" },
      ];
    case "Block":
      return [
        { label: "declarations", value: String(node.declarations.length) },
        { label: "statements", value: String(node.statements.length) },
      ];
    case "If":
      return [
        { label: "condition", value: "(expr)" },
        { label: "then", value: "(block)" },
        { label: "else", value: node.elseBranch ? "(block)" : "—" },
      ];
    case "While":
      return [
        { label: "condition", value: "(expr)" },
        { label: "body", value: "(block)" },
      ];
    case "Return":
      return [{ label: "value", value: node.value ? "(expr)" : "void" }];
    case "ExpressionStatement":
      return [{ label: "expression", value: "(expr)" }];
    case "BinaryOp":
      return [{ label: "operator", value: node.operator }];
    case "UnaryOp":
      return [{ label: "operator", value: node.operator }];
    case "Assignment":
      return [{ label: "target", value: node.target.name }];
    case "Literal":
      return [
        { label: "type", value: node.literalType },
        { label: "value", value: String(node.value) },
      ];
    case "Variable":
      return [{ label: "name", value: node.name }];
    case "Call":
      return [
        { label: "callee", value: node.callee },
        { label: "args", value: String(node.args.length) },
      ];
    default:
      return [];
  }
}

function childrenOf(node: AstNode): AstNode[] {
  switch (node.nodeType) {
    case "Program":
      return node.declarations;
    case "FunctionDecl":
      return [...node.params, node.body];
    case "VarDecl":
      return node.initializer ? [node.initializer] : [];
    case "Block":
      return [...node.declarations, ...node.statements];
    case "If":
      return [node.condition, node.thenBranch, ...(node.elseBranch ? [node.elseBranch] : [])];
    case "While":
      return [node.condition, node.body];
    case "Return":
      return node.value ? [node.value] : [];
    case "ExpressionStatement":
      return [node.expression];
    case "BinaryOp":
      return [node.left, node.right];
    case "UnaryOp":
      return [node.operand];
    case "Assignment":
      return [node.value];
    case "Call":
      return node.args;
    case "Parameter":
    case "Literal":
    case "Variable":
      return [];
    default:
      return [];
  }
}

const NODE_BADGE_COLORS: Record<string, string> = {
  // structural
  Program: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  FunctionDecl: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  VarDecl: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
  Parameter: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
  Block: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  If: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  While: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  Return: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  ExpressionStatement: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  // expressions
  BinaryOp: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  UnaryOp: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  Assignment: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
  Literal: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
  Variable: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
  Call: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
};

function AstTreeNode({ node, depth }: AstNodeProps) {
  const [open, setOpen] = useState(true);
  const children = childrenOf(node);
  const hasChildren = children.length > 0;
  const fields = fieldsFor(node);
  const badgeClass =
    NODE_BADGE_COLORS[node.nodeType] ??
    "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

  return (
    <div className="select-none">
      <div
        className={
          "group flex items-start gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-muted/50" +
          (hasChildren ? " cursor-pointer" : "")
        }
        style={{ paddingLeft: `${depth * 16 + 6}px` }}
        onClick={() => hasChildren && setOpen((o) => !o)}
      >
        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground">
          {hasChildren ? (
            open ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )
          ) : null}
        </span>
        <span
          className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badgeClass}`}
        >
          {node.nodeType}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {fields.map((f) => (
            <span key={f.label} className="font-mono">
              <span className="text-muted-foreground/70">{f.label}:</span>{" "}
              <span className="text-foreground/90">{f.value}</span>
            </span>
          ))}
        </span>
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground/60">
          {node.line}:{node.column}
        </span>
      </div>
      {hasChildren && open && (
        <div className="border-l border-border/40" style={{ marginLeft: `${depth * 16 + 14}px` }}>
          {children.map((child, idx) => (
            <AstTreeNode key={idx} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function AstPanel({ ast }: AstPanelProps) {
  if (!ast) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        No AST could be built. Fix the syntax errors and the tree will appear here.
      </div>
    );
  }
  return (
    <ScrollArea className="h-full">
      <div className="p-2 font-mono text-sm">
        <AstTreeNode node={ast} depth={0} />
      </div>
    </ScrollArea>
  );
}
