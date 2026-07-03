# MiniLang++ Compiler Front-End

An interactive front-end compiler for **MiniLang++**, a simplified imperative
programming language. Built for **CS3045 — Compiler Construction** (Complex
Computing Problem).

It implements every phase of a compiler front-end:

| Phase | File | Output |
|-------|------|--------|
| 1. Lexical Analyzer   | `src/lib/compiler/lexer.ts`    | Token stream + invalid-lexeme errors |
| 2. Syntax Analyzer    | `src/lib/compiler/parser.ts`   | Abstract Syntax Tree (recursive descent) |
| 3. Semantic Analyzer  | `src/lib/compiler/semantic.ts` | Scoped symbol tables + type checking |
| 4. Intermediate Code  | `src/lib/compiler/tac.ts`      | Three-Address Code (TAC) |
| 5. Orchestrator       | `src/lib/compiler/index.ts`    | Runs all phases, bundles samples |

**Optional challenge add-ons** (also implemented):
- Constant folding (toggleable in the UI)
- Uninitialized-variable-use detection
- Unused-variable warnings
- Scope shadowing with nested block scopes

---

## Quick start

### Requirements
- **Node.js 20+** (or [Bun](https://bun.sh) — faster)
- npm / pnpm / yarn / bun — any works

### Install & run
```bash
npm install
npm run dev
```

Then open **http://localhost:3000** in your browser. That's it.

> If you use Bun instead: `bun install && bun run dev`

### Other scripts
```bash
npm run lint    # run ESLint
npm run build   # production build
```

---

## How to use the IDE

The app is a single page split into two columns:

- **Left** — a syntax-highlighted code editor for MiniLang++.
  The line-number gutter marks error lines with a red dot.
- **Right** — tabbed results panel with five tabs:

  | Tab           | What it shows                                              |
  |---------------|------------------------------------------------------------|
  | **Tokens**        | Every token with its category, lexeme, position, literal   |
  | **AST**           | The full abstract syntax tree (collapsible nodes)          |
  | **Symbol Table**  | Nested scopes with every declared variable / function      |
  | **Diagnostics**   | All errors + warnings grouped by phase and severity        |
  | **TAC**           | Three-address code listing with labels and temporaries     |

### Header controls
- **Sample dropdown** — load one of 5 bundled programs:
  1. `max()` — the exact sample from the project statement
  2. Type-checking demo (int / float / bool)
  3. Nested scopes & while loop
  4. Error showcase (lexical + syntax + semantic errors)
  5. Constant-folding demo
- **Constant folding** toggle — fold compile-time constant expressions
- **Generate TAC** toggle — turn three-address code generation on/off
- **Reset** — restore the default sample

---

## MiniLang++ language reference

### Types
```
int    float    bool    void
```

### Variable declarations
```cpp
int x = 10;
float pi = 3.14;
bool flag = true;
int uninitialized;       // allowed, flagged as uninitialized if read
```

### Functions
```cpp
int max(int a, int b) {
  if (a > b) { return a; }
  else        { return b; }
}
```
- Parameters are typed.
- Return type is enforced (non-void functions must return on all paths).
- Functions may call each other regardless of declaration order.

### Control structures
```cpp
if (cond) { ... } else { ... }
while (cond) { ... }
return expr;
```

### Expressions (by precedence, lowest → highest)
```
assignment  : =
logical or  : ||
logical and : &&
equality    : == !=
relational  : < > <= >=
additive    : + -
multiplicative : * / %
unary       : ! -
primary     : literal | identifier | call | ( expr )
```

### Type rules
- Arithmetic on `int` / `float` → `int` (if both int) or `float` (if either float).
  Division `/` always yields `float`.
- Relational operators require numeric operands → result is `bool`.
- `==` / `!=` accept matching numeric OR matching `bool` operands.
- `&&` / `||` / `!` require `bool` operands.
- Assignment allows `int → float` widening (but NOT `float → int`).

### Comments
```cpp
// line comment
/* block comment */
```

---

## Project structure

```
.
├── src/
│   ├── app/
│   │   ├── layout.tsx          # root layout + metadata
│   │   ├── page.tsx            # the IDE page (single route)
│   │   └── globals.css         # Tailwind theme
│   ├── components/
│   │   ├── compiler/
│   │   │   ├── code-editor.tsx        # syntax-highlighted editor
│   │   │   ├── tokens-panel.tsx       # token table
│   │   │   ├── ast-panel.tsx          # collapsible AST tree
│   │   │   ├── symbol-table-panel.tsx # nested scope cards
│   │   │   ├── errors-panel.tsx       # diagnostics list
│   │   │   ├── tac-panel.tsx          # TAC listing
│   │   │   └── stats-bar.tsx          # summary chips
│   │   └── ui/                # shadcn/ui components
│   └── lib/
│       └── compiler/
│           ├── types.ts       # all shared types
│           ├── lexer.ts       # Phase 1 — Lexical analyzer
│           ├── parser.ts      # Phase 2 — Recursive-descent parser
│           ├── semantic.ts    # Phase 3 — Symbol tables + type checker
│           ├── tac.ts         # Phase 4 — Three-address code generator
│           └── index.ts       # Orchestrator + sample programs
├── public/                    # static assets
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── components.json
└── eslint.config.mjs
```

The entire compiler lives in `src/lib/compiler/` — six TypeScript files, no
external dependencies, fully type-safe, and runs entirely in the browser.

---

## Tech stack
- **Next.js 16** (App Router) + **TypeScript 5**
- **Tailwind CSS 4** + **shadcn/ui** component library
- **lucide-react** icons
- The compiler itself is pure TypeScript — no parser generator, no external
  compiler library.

---

## For the technical report

If you need to write the accompanying report (Times New Roman 12, per the
brief), the relevant sections map cleanly to the source:

- **System Design** → grammar & architecture in `parser.ts` header comment,
  scope model in `semantic.ts` header comment.
- **Implementation Details** → each file's header comment explains the algorithm.
- **Testing** → the 5 bundled sample programs in `src/lib/compiler/index.ts`
  (`SAMPLE_PROGRAMS`) serve as ready-made test cases covering valid programs,
  type errors, scope errors, lexical errors, and constant folding.
