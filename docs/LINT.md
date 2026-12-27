# The style check (planned)

`STYLEGUIDE.md` is enforced by review today. This is the plan for a style check, `style-check.js` beside the other tools in `tests/tools/`, that reads baseline's own scripts and reports where they leave the guide. Nothing here is built yet.

## What it reads

| Files | Language | Rules |
|---|---|---|
| `baseline.js`, `xscript.js`, `run.js`, `compile.js`, `debugger/inspector.js` | hand-written ES3 | all of them |
| `tests/tools/*.js`, `tests/harness/*.js`, `tests/probes/*.js` | ES3 (cscript) or Node | the layout, naming and hazard rules; the ES3-only rules for the ones cscript runs |
| the `.esx.js` modules of `console/`, `debugger/`, `fetch/`, `crypto/`, `highlight/` | ESX | the rules that do not depend on ES3: layout, labels, quotes, comments, `void null` |
| `tests/fixtures/**` | ESX, on purpose | none: fixtures write whatever the case needs |

## How it works

- **Baseline reads the code.** The check loads `baseline.js` in Node, as the other tools do, and uses its own lexer and parser: every token and node with its line and column, and the comments. No regular expressions over source text, apart from inside comments (Stage Rules: trees, not text).
- **Rules are a table.** Each has an ID, the guide's section it enforces, a level (`error` or `warning`), and a function from the tree to findings. `--rule=ID` runs one; `--list` prints them.
- **Output** is one line a finding: `baseline.js:1234:9 S-LABEL-1 a for loop has no label (Labeled Blocks & Loops)`, then a count by rule. Errors make the exit code 1; warnings do not.
- **Exceptions** are written where they happen: `// style: allow S-QUOTE-1 (the message quotes an apostrophe)` on the line or the line above, and the reason is required. The check counts them, so they stay few.
- **Fixing:** `--fix` only for edits that cannot change meaning (operator and literal spacing, a trailing comma, indentation by tabs). Everything else is reported, for a person to fix.

## The rules

Phase 1, the JScript hazards. These find bugs, not looks, so they are errors from the first day:

| ID | Rule (guide section) | How |
|---|---|---|
| H-UNDEFINED-1 | no bare `undefined`: `void null`, or `void 0` only in minified output (Null & Undefined) | an `Identifier` named `undefined` that is not a property name; `void 0` in source |
| H-VTAB-1 | no `\v` in a string or regex (String Escapes) | the raw text of string and regex tokens |
| H-FUNC-1 | no function declaration in a block, no named function expression (Function Declarations) | tree |
| H-VAR-1 | no name declared twice in one function, `catch` parameters included (Variable Declarations) | baseline's scope analysis |
| H-COMMA-1 | no trailing comma in an array or object literal (Object & Array Literals) | tokens |
| H-RESERVED-1 | a reserved word as a property name is quoted (Object & Array Literals) | tree |
| H-QUIRK-1 | `splice` with a count, `parseInt` with a radix, no `substr`, no `split` by a regex, no use of `unshift`'s value (Built-ins) | tree, by method name |
| H-ES3-1 | ES3 syntax and ES3 built-ins only, in the ES3 files (Language Target, Built-ins) | baseline's feature check with `"use es3"`, and calls of `indexOf`, `forEach`, `map`, `filter`, `trim`, `Object.keys`, `JSON` and the like |

Phase 2, layout:

| ID | Rule (guide section) |
|---|---|
| L-SPACE-1 | one space around binary, compound-assignment and ternary operators; none after a unary one; one after `typeof`, `void`, `delete`, `new` (Operator Spacing) |
| L-LITERAL-1 | `{ a: 1 }` padded, `[1, 2]` not, `{}` and `[]` empty (Object & Array Literals) |
| L-STATEMENT-1 | one statement a line (One Statement Per Line) |
| L-BODY-1 | a one-statement body of `if`, `while` or `for` on its own line (One-liner Statement Bodies) |
| L-BLANK-1 | a blank line between unrelated blocks, and before a standalone `break` or `continue` (Block Separation, Labeled Blocks & Loops) |
| L-LABEL-1 | `for` loops and standalone blocks labeled, in `snake_case`; `break` and `continue` name their label (Labeled Blocks & Loops) |
| L-VAR-1 | `var` at the top of its function or in a `for` header; several in comma-first form (Variable Declarations) |
| L-SWITCH-1 | each `case` body in braces, closed by `} break;` (Case Structure) |
| L-BRACES-1 | siblings of an `if` chain braced alike; a braced block of one statement leaves off its semicolon (Sibling Block Consistency) |
| L-CHAIN-1 | three or more `||` or `&&` conditions in the broken form, led by `false` or `true` (Conditionals) |
| L-TERNARY-1 | a ternary that breaks leads its lines with `?` and `:` (Ternaries) |
| L-INDENT-1 | four spaces, no tabs (Indentation & Layout) |

Phase 3, comments and names:

| ID | Rule (guide section) |
|---|---|
| C-HEADER-1 | every function has a header comment (Function Declarations) |
| C-JSDOC-1 | JSDoc's own tags only; the ` - ` dashes of a block line up; no `@returns` on a `void` function (Documentation Comments) |
| C-TYPE-1 | `/*:type*/` annotations without spaces (Type Annotation Comments) |
| C-BLANK-1 | an empty block, body or loop says `/* INTENTIONALLY LEFT BLANK */` (Intentionally Blank Statements) |
| C-CRUMB-1 | the closing-brace breadcrumb, where its conditions hold (Closing Brace Breadcrumbs) |
| C-CITE-1 | a spec citation reads `// ECMA-262 §N Title` (Spec Citations) |
| C-CHAR-1 | a number compared with a character code carries its `/* 'x' */` comment (Character Codes) |
| C-REGEX-1 | a `replace` callback takes every positional parameter, through `$$, $_` (Regex Callbacks) |

Phase 4, the rules that need judgment, as warnings only:

| ID | Rule (guide section) |
|---|---|
| W-QUOTE-1 | single quotes for symbols, double for messages and generated code (String Quote Convention): a `throw`'s message in single quotes, or a one-word symbol in double, is reported |
| W-NAME-1 | `camelCase` names, `UPPERCASE` constants (Naming Conventions) |

## Phases

0. **The guide first.** Add the `void 0` exception to Null & Undefined (done with this plan), and make the generated output follow it: `esUndefined()` gives `void 0` in every format today; it gives `void null` except under `minify`. That changes every compiled output's text (not its meaning), so it lands with the usual full check and an interleaved timing.
1. **The tool and the hazard rules** (phase 1 above), run over the files, the findings fixed or excepted, then the check added to the full run.
2. **Layout**, with `--fix` for spacing and indentation; the fixes go in one commit of their own, apart from any change of meaning.
3. **Comments and names**, then the warnings.

Each phase ends with the check clean on every file it reads, so a new finding is always new code.

## Open questions

- Should the check take any folder, for projects built on baseline that keep this guide? (The rules for ESX modules would serve them as they are.)
- Which ES3 files are "the ES3 files" for H-ES3-1: is `debugger/inspector.js` one (it is), and are the cscript test tools?
