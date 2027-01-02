# The style check

`STYLEGUIDE.md` says how baseline's own code is written. `tests/tools/style-check.js` reads that code and reports where it leaves the guide: `node tests/tools/style-check.js`. It was built in phases (below), all done: every file it reads keeps every rule, so a finding is always new code. Run it with the other checks (`tests/README.md`).

## What it reads

| Files | Language | Rules |
|---|---|---|
| `baseline.js`, `xscript.js`, `run.js`, `compile.js`, `debugger/inspector.js` | hand-written ES3 | all of them |
| `tests/tools/*.js`, `tests/harness/*.js`, `tests/probes/*.js`, `tests/all.js` | ES3 (cscript), or Node when the file calls `require()` | all of them for the ones cscript runs; the layout, comment and naming rules for the Node ones, since the JScript hazards are no hazard in code JScript never runs |
| the `.esx.js` modules of `console/`, `crypto/`, `debugger/`, `domparser/`, `encoding/`, `fetch/`, `highlight/`, `jsonl/`, `markdown/`, and the bible (`tests/bible/bible.esx.js`) | ESX | the rules that do not depend on ES3: layout, labels, quotes, comments, `void null` |
| `tests/fixtures/**` | ESX, on purpose | none: fixtures write whatever the case needs |

Given paths, files or folders, it reads those instead (`node tests/tools/style-check.js ..\other-project`), so a project built on baseline that keeps this guide can use it: a `.esx.js` file is read as ESX, and any other `.js` file as Node code when it calls `require()` and as ES3 when it does not; `--es3`, `--esx` or `--node` names the language instead.

## How it works

- **Baseline reads the code.** The check loads `baseline.js` in Node, as the other tools do, and uses its own lexer and parser: every token and node with its line and column, and the comments. No regular expressions over source text, apart from inside comments (Stage Rules: trees, not text).
- **Rules are a table.** Each has an ID, its phase, the guide's section it enforces, a level (`error` or `warning`), the languages it reads, and a function from the tree to findings. `--rule=ID` runs one; `--list` prints them all.
- **Phases.** `--phase=N` runs the rules of phases 1 to N. Without it the check runs the phases the files are clean of, so a finding is always new code; `--phase=4` shows everything still to do.
- **Output** is one line a finding, `baseline.js:1234:9 L-LABEL-1 a for loop without a label (Labeled Blocks & Loops)`, then a count by rule. Errors make the exit code 1; warnings do not.
- **Exceptions** are written where they happen, and give their reason: `// style: allow H-QUIRK-1 (the probe measures this quirk)`, after the code on the finding's line, or alone on the line above it. The check counts them, so they stay few. Three rules of its own keep them honest: S-ALLOW-1 (an exception without its reason, an error), S-ALLOW-2 (one that excuses nothing, a warning), and S-PARSE-1 (a file baseline cannot read).
- **Fixing:** `--fix` makes only the edits that cannot change what the code means, and reports everything else, for a person to fix:
  - operator and literal spacing, a trailing comma, tabs in the indentation;
  - `void null` for a bare `undefined`, and for `void 0`;
  - a second `var` of a name the function already declares (the `var` is dropped, and the value is assigned as before);
  - the broken form of a long condition (`true && a` is `a`, and `false || a` is `a`);
  - the semicolon of a braced block's only statement, a blank line, and a one-line body moved to a line of its own;
  - `/* INTENTIONALLY LEFT BLANK */` in an empty block or body;
  - the lined-up ` - ` dashes of a JSDoc block, and a breadcrumb written or corrected;
  - a character's name after its code, where the guide names it (`/* <CR> */`, `/* '~' */`);
  - the name of the standard before a citation's `§`;
  - the positional parameters a `replace` callback leaves out (`$$, $_`), which it is given but does not read.

## The rules

Phase 1, the JScript hazards. These find bugs, not looks, so they are errors from the first day:

| ID | Rule (guide section) | How |
|---|---|---|
| H-UNDEFINED-1 | no bare `undefined`: `void null`, or `void 0` only in minified output (Null & Undefined) | an `Identifier` named `undefined` that is not a property name; `void 0` in source |
| H-VTAB-1 | no `\v` in a string or regex (String Escapes) | the raw text of string and regex tokens |
| H-FUNC-1 | no function declaration in a block, no named function expression (Function Declarations) | tree |
| H-VAR-1 | no name declared twice in one function, `catch` parameters included (Variable Declarations) | each function's parameters, `var` names, function names and `catch` parameters, not counting nested functions |
| H-COMMA-1 | no trailing comma in an array or object literal (Object & Array Literals) | tokens |
| H-RESERVED-1 | a reserved word as a property name is quoted (Object & Array Literals) | tree |
| H-QUIRK-1 | `splice` with a count, `parseInt` with a radix, no `substr`, no `split` by a regex, no use of `unshift`'s value (Built-ins) | tree, by method name |
| H-ES3-1 | ES3 syntax and ES3 built-ins only, in the ES3 files (Language Target, Built-ins) | baseline's feature check with `"use es3"`, and calls of `forEach`, `map`, `filter`, `trim`, `Object.keys`, `JSON` and the like. The built-ins part reads the compiler's code only: `baseline.js`'s Interpreter and Runtime sections implement the built-ins, and may use what the runtime installs |

Phase 2, layout:

| ID | Rule (guide section) |
|---|---|
| L-SPACE-1 | one space around binary, compound-assignment and ternary operators (more before an assignment's `=`, to align it); none after a unary one; one after `typeof`, `void`, `delete`, `new` (Operator Spacing) |
| L-LITERAL-1 | `{ a: 1 }` padded, `[1, 2]` not, `{}` and `[]` empty (Object & Array Literals) |
| L-STATEMENT-1 | one statement a line (One Statement Per Line) |
| L-BODY-1 | a one-statement body of `if`, `else`, `while` or `for` on its own line (One-liner Statement Bodies) |
| L-BLANK-1 | a blank line between an `if`, a `while` loop, a `for` loop and a group of declarations, when two of different kinds meet, and before a standalone `break` or `continue` (Block Separation, Labeled Blocks & Loops) |
| L-LABEL-1 | `for` loops and standalone blocks labeled, in `snake_case`; `break` and `continue` name their label, but for a `break` out of a switch (Labeled Blocks & Loops) |
| L-VAR-1 | a `var` that gives values where it first gives them, in any block, with any bare names beside them; one that gives no value at the top of its function or in a `for` header. Several in comma-first form: each name with a value on a line of its own, the names without values after them, sharing the last line if they like. The file's own top level, the program's or its wrapper function's, keeps its declarations by the code they serve (Variable Declarations) |
| L-SWITCH-1 | each `case` body in braces, closed by `} break;`, or by another jump out of the case on the brace's line (`} return;`); a body that ends with a jump needs none, and so does one that falls through on purpose, with a comment saying so (`/* falls through */`) (Case Structure) |
| L-BRACES-1 | the branches of an `if` chain braced alike; a braced block of one statement, in an `if` chain or a case, leaves off its semicolon (Sibling Block Consistency) |
| L-CHAIN-1 | the condition of an `if`, `while` or `do` with three or more `\|\|` or `&&` operands in the broken form, led by `false` or `true` (Conditionals) |
| L-TERNARY-1 | a ternary that breaks leads its lines with `?` and `:` (Ternaries) |
| L-INDENT-1 | four spaces, no tabs (Indentation & Layout) |

Phase 3, comments and names:

| ID | Rule (guide section) |
|---|---|
| C-HEADER-1 | every function longer than ten lines, brace to brace, has a header comment: a declaration, a function stored in a variable or by an assignment, a method (Function Declarations). A shorter one, and one passed to a call or returned, needs none |
| C-JSDOC-1 | JSDoc's own tags only; the ` - ` dashes of a block line up; no `@returns` on a `void` function (Documentation Comments) |
| C-TYPE-1 | `/*:type*/` annotations without spaces (Type Annotation Comments) |
| C-BLANK-1 | an empty block, body or loop says `/* INTENTIONALLY LEFT BLANK */` (Intentionally Blank Statements) |
| C-CRUMB-1 | the closing-brace breadcrumb of a labeled statement or a switch, where its conditions hold: the labels, switches and cases from the function's level down (`// :prologue | switch FLAG_WORDS[name]`). A loop whose body is not a block shares its brace with what is inside it, which writes the breadcrumb (Closing Brace Breadcrumbs) |
| C-CITE-1 | a spec citation reads `// ECMA-262 §N Title`, or names its standard another way (`// Console Standard §2.1 Logger`). A line that goes on from the one above, or a comment after code, is prose (Spec Citations) |
| C-CHAR-1 | a number compared with a character code, or added to or taken from one, carries its `/* 'x' */` comment; limits, surrogates, `0` as a bound and `1` added or taken away stay bare (Character Codes) |
| C-REGEX-1 | a `replace` callback takes every positional parameter, through `$$, $_` (Regex Callbacks) |

Phase 4, the rules that need judgment, as warnings only:

| ID | Rule (guide section) |
|---|---|
| W-QUOTE-1 | single quotes for symbols, double for messages and generated code (String Quote Convention): a `throw`'s message in single quotes, or a one-word symbol compared in double, is reported |
| W-NAME-1 | `camelCase` names, `UPPERCASE` constants, constructors in `PascalCase`, and globals namespaced by a prefix in capitals (`COVERAGE_hit`) (Naming Conventions) |

## Phases

0. **The guide first. Done.** Null & Undefined has the `void 0` exception, and the generated output follows it: `esUndefined()` builds `void null`, and the printer writes it `void 0` only under `minify`. That changed every compiled output's text, not its meaning; every suite passed on it, and interleaved timing showed no change.
1. **The tool and the hazard rules. Done.** The first run found 116 bare `undefined` in the ESX modules and `baseline.js`, 30 names declared twice in one function (most of them a second `for(var index …)`, the rest `catch(error)` twice), and six calls of `substr` or of `split` by a regex. All are fixed; the probes in `tests/probes/jscript-quirks.js` that measure the quirks carry exceptions.
2. **Layout. Done**, in a commit of its own that changes no meaning. `--fix` made about 680 of the edits: 319 conditions written in the broken form, the semicolons of braced blocks of one statement, blank lines, and one-line bodies moved to lines of their own. 823 labels were named after what each loop walks (`elements: for(… index < node.elements.length …)`, `files: for(const file of …)`, `node_keys: for(var key in node)`), and each bare `break` and `continue` got its loop's label. 83 case bodies went into braces, the one-line functions and `var` declarations were laid out by hand, and three `if` chains were braced alike. Each step was checked against the code before it: the same tokens, apart from the labels, semicolons and leading `true &&` or `false ||`, the same comments before the same tokens, and the same syntax trees, case braces aside.
3. **Comments and names, then the warnings. Done.** `--fix` added most of the comments: the words in 13 empty blocks, 27 breadcrumbs, names after 24 character codes (the SGR codes in `console/ansi.esx.js` got their meanings by hand instead, since they are no characters), the standard's name before 30 citations, and the parameters 14 `replace` callbacks left out. 176 functions of more than ten lines got a header written for them, in each file's own style: a JSDoc block with `@param` and `@returns` from the signature's annotations where the file's headers are JSDoc. Two `own_` variables in `baseline.js` became `ownRefs` and `ownNames`, and four thrown messages went into double quotes. Each step was checked against the code before it: the same syntax trees, the added parameters and the renames aside.

Each phase ended with the check clean on every file it reads, and `CLEAN_PHASE` in the tool raised to it; it is 4 now, every rule. When phase 1 landed, `--phase=4` had found 3,043 errors and 25 warnings in all.

## Decisions

1. **Any folder** (2026-12-27): yes. With no paths the check reads baseline's own files; given paths, it reads those, with the ESX rules for modules.
2. **Which files are ES3 for H-ES3-1** (2026-12-27): `debugger/inspector.js`, and the test tools that cscript runs, since anything cscript runs is JScript. The Node tools are not.
3. **Where a `var` goes** (2026-12-28): where its value is first given, in any block, rather than at the top of its function, and in a declaration of several names, the house habit of `baseline.js`: each name with a value on a line of its own, the bare names together on the last line. The guide's Variable Declarations section changed to say so. H-VAR-1, which keeps each name declared once in a function, holds the hazard the old rule guarded against; moving 187 declarations to the top would have split each into a bare `var` there and an assignment where it was.
4. **Which functions need a header** (2026-12-28): those longer than ten lines, brace to brace. Of the 539 functions without one, 177 were one to three lines long, such as `esNull`, whose name and body say what a header would.
