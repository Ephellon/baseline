# Style Guide

This document outlines the rules and conventions used in `baseline.js`. All contributors must follow these to keep the transpiler consistent, reliable, and maintainable.

Rules are grouped by concern. Where a rule references another, the section name is used rather than a number so cross-references survive reorganization.

Unless a rule says otherwise, it governs the **source** of `baseline.js`. The rules for the code baseline **generates** are collected under **Generated Output**. `CONTRACT.md` defines what "correct" means for both; `GRAMMAR.md` defines the input language. `tests/tools/style-check.js` checks the code against them, in the phases `LINT.md` describes.

---

## I. Environment

### Language Target
- `baseline.js` is hand-written ES3 and runs as-is under Windows Script Host (`cscript`, the legacy JScript engine). There is no build step: the file in the repository is the file that ships.
- Use `var` exclusively. `const`, `let`, arrow functions, template literals, `??`, destructuring, spread, classes, getters/setters and every other ESX feature are unavailable in the source.
- The **output** of baseline is ES3 that JScript runs with the meaning the input had. See **Generated Output**.

### Built-ins
- Compiler code uses **only ES3 built-ins** — never a polyfill, including baseline's own. User code can replace any polyfill; that must never change how baseline compiles.
- ES3 has no `Array.prototype.indexOf`, `forEach`, `map`, `filter`, `Array.isArray`, `Object.keys`, `Object.defineProperty`, `JSON`, or `String.prototype.trim`. Write the loop instead.
- Strings cannot be indexed: `"abc"[1]` is `undefined` in JScript. Use `charAt(i)` / `charCodeAt(i)`.
- JScript's built-ins break the spec in ways the compiler must not trip over. Each item below is measured by `tests/probes/jscript-quirks.js`:
  - `splice(start)` without a delete count removes nothing. Always pass the count.
  - `unshift` returns `undefined`. Never use its return value.
  - `split` with a **regex** separator drops empty pieces and capture groups. Split with a string separator, or scan.
  - `substr` ignores a negative start. Use `slice`.
  - `parseInt("08")` is `0`. Always pass the radix.
  - After a zero-length match, a global regex's `lastIndex` is one past where the spec puts it. Loops over `exec` must advance the cursor themselves.
  - A capture group that did not take part in a match is `''`, not `undefined`, both in `exec` results and in `replace` callbacks. Never test a group against `null`; look at the matched text instead.
  - `Object.prototype.toString.call(null)` is `"[object Object]"`. Test for `null` directly.

### Null & Undefined
- Never use the bare identifier `undefined` — JScript lets any script assign to it. Use `void null` instead. `void 0` is the minified form, for minified output only (the `minify` format), where bytes count.
- Prefer `x == null` to test for both `null` and `void null` at once. Use `x === void null` only when you specifically mean "undefined, not null."

---

## II. Names & Declarations

### Naming Conventions
- **Variables & functions**: `camelCase`
- **Semantic constants** (values that never change by design): `UPPERCASE`
- **Labels**: `snake_case`
- **Short names** (`$`, `_`, `k`, `v`, `i`, `j`) are acceptable inside tight, self-evident scopes. Verbosity is reserved for broader scopes.
- **Constructors and classes**: `PascalCase`.
- **Namespaced globals**: a prefix in capitals and an underscore keeps a file's globals apart from the code it runs beside (`COVERAGE_hit`, in the coverage probe that runs before an instrumented `baseline.js`).
- **Proof rule IDs**: every lowering rule has an ID of the form `R-FEATURE-N` (e.g. `R-GEN-3`). The ID appears in the rule's header comment and in the matching case of `PROOF.md`, so either can be found from the other.

### Variable Declarations
- Declare each variable with `var` once in the function that owns it: where its value is first given (`var item = items[index];`, in a loop body too), in the header of the `for` loop that uses it, or, for a variable with no value yet, at the top of the function. A `var` that gives values may declare bare names beside them, on its last line.
- Multiple declarations use comma-first style, with `var` on the first line only. Each name with a value has a line of its own; the names without values come after them, and may share the last line:
  ```javascript
  var result = ''
      , parts  = []
      , depth  = 0
      , code, next;
  ```
- Never declare the same name twice in one function, even in separate blocks — `var` has no block scope, and JScript also hoists `catch` parameters into the enclosing function, so `catch(error)` collides with any other `error` in that function. A `var` inside a block is still the function's: a function made in a loop that reads it sees its latest value, not the one of its own turn.
- Prefer prefix `++i` / `--i` everywhere **except** the step expression of a `for` loop header, where either form is acceptable.

### String Quote Convention
- **Single quotes** `'...'` for strings the codebase treats as constants — internal token type names, sentinel values, flags, and any string the program reasons about as a fixed symbol:
  ```javascript
  node.type = 'KEYWORD';
  var FLAG = 'binary';
  tokens.push({ type: 'operator', flag: 'COMMA' });
  ```
- **Double quotes** `"..."` for strings that are mutable by nature — user-facing messages, error text, and generated code fragments:
  ```javascript
  throw new SyntaxError("Unexpected token at line " + line);
  out += "var " + name + " = void null;";
  ```
- The distinction communicates intent: single quotes say *"fixed symbol the program reasons about"*; double quotes say *"content that could change"*.
- Mixing is permitted only when the string itself contains the other quote character and escaping would harm readability.

### Type Annotation Comments
- Inline type comments use `/*:type*/` with **no spaces** inside.
- Nullable types use `/*:?type*/`.
- Return types follow the closing `)` of the parameter list: `) /*:type*/ {`.
  ```javascript
  function skipWS(s /*:string*/, i /*:number*/) /*:number*/ {
      while(i < s.length && /\s/.test(s.charAt(i)))
          ++i;

      return i;
  }
  ```

---

## III. Expressions

### Operator Spacing
- Put a single space before and after binary operators: `+`, `-`, `*`, `/`, `%`, `=`, `==`, `===`, `!=`, `!==`, `<`, `>`, `<=`, `>=`, `&&`, `||`, `<<`, `>>`, `>>>`, `&`, `|`, `^`, `in`, `instanceof`, and all compound-assignment forms (`+=`, `-=`, etc.). In test fixtures, the newer operators (`**`, `??`, `&&=`, `??=`, …) and the additions' (`|>`, `.=`, `~=`) follow the same rule.
- Unary operators (`!`, `~`, `-`, `+`, `++`, `--`) are written flush against their operand — no space between operator and operand. Keyword operators (`typeof`, `void`, `delete`, `new`) take one space:
  ```javascript
  var inv  = !flag;
  var neg  = -value;
  var bits = ~mask;
  var none = void null;
  ++cursor;
  ```
- Ternary `?` and `:` are spaced like binary operators inline (`x ? y : z`). Multi-line layout is governed by the **Ternaries** rule below.
- The object literal colon is **not** an operator — spacing inside object literals is governed by the **Object & Array Literals** rule.
- Examples:
  ```javascript
  // Correct
  var result = a + b * c;
  var mask   = (2 << (Math.log(n - 1) / Math.LN2)) - 1;
  if(x == null || y !== 0) { ... }

  // Incorrect
  var result=a+b*c;
  if(x==null||y!==0) { ... }
  var inv = ! flag;
  var neg = - value;
  ```

### Object & Array Literal Spacing
- **Object literals** are padded with a single space inside the braces: `{ key: value }`.
  - Empty objects: `{}` — no space.
- **Array literals** are **not** padded: `[1, 2, 3]`.
  - Empty arrays: `[]` — no space.
- Never leave a trailing comma in either. JScript counts `[1, 2,]` as three elements and rejects `{ a: 1, }` as a syntax error.
- Property names that are reserved words are quoted, both as keys and in access: `{ 'class': c }`, `node['default']`. JScript rejects `{ class: c }` and `node.default`.
- The distinction mirrors their semantics: an object is a named-member structure and benefits from visual breathing room; an array is an ordered sequence and reads naturally compact.
  ```javascript
  // Correct
  var node  = { type: 'KEYWORD', value: 'for' };
  var empty = {};
  var arr   = [1, 2, 3];
  var none  = [];
  var mixed = { keys: ['a', 'b'] };

  // Incorrect
  var node = {type: 'KEYWORD', value: 'for'};
  var arr  = [ 1, 2, 3 ];
  var tail = [1, 2, 3,];
  ```

### Conditionals
- Two or fewer conditions that can be collapsed into a shorthand test (regex test, lookup table, etc.) should be — prefer brevity:
  ```javascript
  if(/[dgimsuvy]/.test(char))
      flag += char;
  ```
- Three or more conditions that **cannot** be collapsed use the broken logical form, with the logical symbol **leading** each line, prefaced by its identity value:
  - `false` for `||` chains
  - `true` for `&&` chains
  ```javascript
  if(false
      || char === void null
      || char === null
      || char === '\0'
  )
      break tokenizer;
  ```
- When chains of different operators are nested, use parentheses to show grouping — indentation alone is not sufficient.

### Ternaries
- Multi-line ternaries break with `?` and `:` **leading** each new line, aligned under the condition:
  ```javascript
  var type = token.flag === 'paren'
      ? 'PARENTHESIS'
      : token.flag === 'brack'
          ? 'BRACKETS'
          : 'BRACES';
  ```
- Short ternaries that fit comfortably on one line may stay inline: `x ? y : z`.

### String Escapes
- Write the vertical tab as `\x0B`, never `\v` — JScript reads `"\v"` as the letter `v`.

---

## IV. Statements & Control Flow

### One Statement Per Line
- Each statement occupies its own line. Multiple statements on a single line are never permitted, even when short:
  ```javascript
  // Correct
  var item = items[i];

  if(!item)
      continue loop;

  // Incorrect
  var item = items[i]; if(!item) continue;
  ```

### One-liner Statement Bodies
- The body of a one-liner `if`, `while`, or `for` appears on its own line, indented, never inline with the condition:
  ```javascript
  // Correct
  while(i < s.length && /\s/.test(s.charAt(i)))
      ++i;

  // Incorrect
  while(i < s.length && /\s/.test(s.charAt(i))) ++i;
  ```

### Block Separation
- A blank line must separate unrelated blocks. The following count as distinct block types:
  - `if` / `else if` / `else` chains (the whole chain as one unit)
  - `while` loops
  - `for` loops
  - `var` declaration groups
- Consecutive blocks of the **same type** performing the same logical operation (e.g., a run of `while` loops advancing a cursor) may remain unseparated.

### Labeled Blocks & Loops
- `for` loops and standalone blocks must be named with labels. `continue` and `break` always reference their label explicitly. Label names are `snake_case`:
  ```javascript
  tokenizer: while(cursor < length) {
      ...
      word: while(cursor < length) {
          char = input.charAt(++cursor);

          if(/[\w$]/.test(char)) {
              word += char;
          } else {
              tokens.push({ type: 'word', value: word, index: index });

              break word;
          }
      }

      continue tokenizer;
  } // :tokenizer
  ```
- A standalone `continue` or `break` (not the `} break;` switch form — see **Switch Statements**) must always be preceded by a blank line:
  ```javascript
  if(char === '\\') {
      current += char + text.charAt(scanIndex + 1);
      scanIndex += 2;

      continue scan;
  }
  ```

---

## V. Functions

### Function Declarations
- Named function declarations are preferred at outer scope.
- Never declare a function inside a block (`if`, loop, `case`, `try`). JScript hoists it to the enclosing function whether or not the block runs. Declare helpers at function scope instead, or assign an anonymous function expression to a `var` declared at function scope.
- Function expressions are **anonymous**. A named function expression (`var f = function g() {}`) leaks `g` into the enclosing scope in JScript and creates two different function objects.
- Every function longer than ten lines, brace to brace, has a header comment describing what it does and its inputs and outputs at a high level. A shorter one may go by its name and body, though a header is welcome wherever those leave a question.
- Private helpers used only within one stage are defined inside it. Reusable helpers belong in the top-level utility section.

### Regex Callbacks
- All positional parameters are always included, even unused ones (`$0, $1, $$, $_`):
  ```javascript
  text = text.replace(/[\u2028\u2029]/g, function($0, $$, $_) {
      return $0 === '\u2028'
          ? '\\u2028'
          : '\\u2029';
  });
  ```

---

## VI. Switch Statements

### Case Structure
- Each `case` body is wrapped in braces `{}`.
- The closing brace and `break` share a line: `} break;`.
- The braces are for readability only — ES3 has no block scope, so variables used in a case are declared at function scope like any other.

### Sibling Block Consistency
- In an `if` / `else if` / `else` chain:
  - If **any** sibling has braces, **all** siblings must have braces.
  - If braces are present and **any** sibling contains more than one statement, all siblings use indented multi-line formatting.
- A braced block containing exactly one statement omits the trailing semicolon on that statement:
  ```javascript
  if(ch === '(') {
      ++depthParen
  } else if(ch === ')') {
      --depthParen
  }
  ```

---

## VII. Comments & Documentation

### Inline Comments
- Comments explain **why**, not just what. Reserve them for non-obvious logic — spec corner cases, JScript workarounds, sentinel values, evaluation-order constraints.

### Documentation Comments
- A function, constructor or constant that needs a description gets a JSDoc block (<https://jsdoc.app/>) right above it: `/**`, the description, then the tags. Use JSDoc's own tags only: `@param`, `@returns`, `@throws`, `@example`, and `@file` for a file's header.
- The description does not repeat the name: JSDoc takes it from the declaration. A block that covers several functions names them on its first line (`expm1 / log1p`).
- Types in the tags are those of the `/*:type*/` annotations, which stay in the signature; `any` is written `*`. A `void` function has no `@returns`.
- A parameter's description follows ` - `, and the dashes of one block line up:
  ```javascript
  /**
   * Compiles one file, as a module, into a folder.
   *
   * @param {string} path   - the file to compile
   * @param {string} folder - where the compiled copy goes
   */
  ```
  A description that wraps continues on the next line, indented four spaces past the `*`.
- What people call (`baseline()`, `baseline.eval`, the `baseline.*` functions, `xscript.js`, `run.js`, `compile.js`) is described in plain words first, then, after a line "For experienced developers:", with the caveats, deviations, unknowns and reasons. Lines break at natural pauses, never inside parentheses. Internal functions start with the detail.

### Character Codes
- A number that stands for a character carries a comment naming it, right after the number, with spaces inside (unlike a `/*:type*/` annotation): `code === 47 /* '/' */`. The numbers stay as they are, decimal or hex; a table of constants (`CHAR_CODES.SLASH`) would cost a property read at every comparison, and a comment costs nothing.
  - A printable ASCII character is written as itself, in single quotes: `'a'`, `'/'`, `'\'`, and the apostrophe as `"'"`.
  - Any other character is named in angle brackets, as ECMA-262 names white space and line terminators: `<TAB>`, `<LF>`, `<VT>`, `<FF>`, `<CR>`, `<SP>`, `<BS>`, `<NBSP>`, `<ZWNBSP>`, `<ZWNJ>`, `<ZWJ>`, `<LS>`, `<PS>`, `<DEL>`; one with no such name goes by its Unicode name (`<OGHAM SPACE MARK>`, `<REPLACEMENT CHARACTER>`), and a control character with neither by its `\x` escape (`'\x01'`).
- A range names both ends: `code >= 48 /* '0' */ && code <= 57 /* '9' */`. A surrogate range is named once, after its upper bound: `code >= 0xD800 && code <= 0xDBFF /* lead surrogates */`.
- Arithmetic names what it takes away: `code - 48 /* '0' */`, `code - 87 /* 'a' - 10 */`.
- Limits that are not characters (`128`, `0xFFFF`, `0x10FFFF`, and the bounds of ASCII, Latin-1 and UTF-8's two-byte form, `0x7F`, `0xFF`, `0x800`) and the arithmetic of surrogate pairs stay bare, and so do `0` as a bound (`cp < 0`) and `1` added or taken away (the code point before or after).

### Intentionally Blank Statements
- An empty block, function body or loop body that is meant to be empty says so with `/* INTENTIONALLY LEFT BLANK */`, after any comment that explains why:
  ```javascript
  } catch(ignored) {
      // A throw completion wins over errors from return() (§7.4.11 step 5).
      /* INTENTIONALLY LEFT BLANK */
  }

  while(runNextTimer())
      /* INTENTIONALLY LEFT BLANK */;

  function ProxyShell() { /* INTENTIONALLY LEFT BLANK */ }
  ```

### Documentation in Strings
- A message that points at the documents gives a complete URL into the repository, such as `https://github.com/Ephellon/baseline/blob/master/docs/CONTRACT.md#6-deviations`, never a relative path; `tests/tools/docs-check.js` checks that each file and heading exists. Otherwise a string carries no documentation.

### Closing Brace Breadcrumbs
- Closing braces for labeled and nested blocks carry a trailing breadcrumb comment tracing the full nesting path **only when any of the following are true:**
  - The deepest loop or case is more than **three blocks deep**, OR
  - There is **any nested switch** (a switch not root to its parent function), OR
  - There are **more than three cases** in a switch, OR
  - The block is **more than sixty lines** brace-to-brace.
- The breadcrumb traces the full nesting path:
  ```javascript
  } // :label | switch syntax | default | switch char | default
  ```

### Spec Citations
- Code that implements a spec algorithm cites it by section and title on the line above: `// ECMA-262 §13.15.2 Runtime Semantics: Evaluation (AssignmentExpression)`. Cite the edition pinned in `GRAMMAR.md`, ES2025 (tc39.es/ecma262/2025/). A feature it lacks cites the ECMA-262 draft and says so (`ES2027 draft §7.5.4`), or its proposal's page. A module that implements another standard names that one the same way: `// Console Standard §2.1 Logger(logLevel, args)`. In prose, inside a sentence or after code, `§N` alone is enough.

---

## VIII. Code Architecture

### Code Organization
`baseline.js` is one file, grouped into sections in this order:
1. **Environment** — the global object, captured built-ins, shared constants
2. **Diagnostics** — the error types (see **Error Handling**) and source-location helpers
3. **Lexer** — source text to tokens
4. **Parser** — tokens to syntax tree, including early errors and flag directives
5. **Scope Analysis** — binding resolution, closure capture, temporal-dead-zone facts, fresh names
6. **Lowering Passes** — the ordered passes that turn source trees into ES3 trees
7. **Printer** — ES3 tree to source text
8. **Interpreter** — `baseline.eval`, which runs a source tree directly
9. **Runtime** — spec'd global polyfills and the `baseline.*` helpers generated code calls
10. **Orchestration** — `baseline()`, `baseline.eval()`, options and flags, headers and metadata

### Stage Rules
- **Trees, not text**: every stage after the lexer works on the syntax tree. Nothing rewrites source text with regular expressions. Regexes are allowed only inside the lexer, to classify characters.
- **Passes return trees**: lowering passes return syntax trees. Only the printer produces code strings.
- **Declared languages**: each pass states its input language, its output language, and the node types it removes. It has a handler for every node type in its input language. A missing handler is a failure when `baseline.js` loads, never a pass-through at run time.
- **Checked after every pass**: in test runs, a validator confirms that no node type the pass removes is left in its output.
- **Evaluation order**: every operand is evaluated exactly once, in source order. When a rewrite needs a value twice, it stores the value in a temporary. Short-circuit operators stay short-circuit: `a ?? f()` becomes an inline conditional, never a helper call, because a call would evaluate `f()` even when `a` is set.
- **Parentheses belong to the printer**: rules build trees; the printer adds the parentheses that precedence requires. Rules never add parentheses "to be safe".
- **Determinism**: the same input and flags always produce the same output, byte for byte, apart from the timing field in the `@baseline` header. No randomness, no clock, no dependence on property enumeration order.
- **Hygiene**: generated names come from the lowerer's name service: a prefix, then a role and a counter (`bl$t0`, `bl$arguments1`). The prefix is the shortest `bl$`, `bl$$`, … that no identifier in the file starts with (`choosePrefix`). Never build a name by hand, and never rely on a random suffix to avoid collisions.
- **Self-contained rules**: each rule is documented with its ID, its spec citation, and the equivalence it relies on, and does exactly one thing.

### Error Handling
- baseline raises exactly four error types:
  - `SyntaxError` — the input is not in the grammar (`GRAMMAR.md`), breaks an early-error rule, or has a misplaced flag or a flag with the wrong word.
  - `TypeError` — a bad argument or option was passed to `baseline()` or `baseline.eval()`, or a caller option contradicts a file flag.
  - `baseline.UnsupportedError` — the input is valid but asks for something ES3 cannot express (see `CONTRACT.md`).
  - `baseline.InternalError` — a compiler invariant failed. This is always a bug in baseline, never in the input.
- **Never return the input unchanged** because a rule could not apply, and never emit syntax that has not been lowered. If the checked input reaches a pass, the pass handles it.
- Input errors are found **before lowering starts**: the parser and the feature check reject everything the passes do not handle. A lowering pass may only raise `baseline.InternalError`.
- Every input error names the line, the column, and the offending source text.
- Build messages with `[...].join('')`, written inline in the `throw`, not assigned to a variable first:
  ```javascript
  throw new SyntaxError([
      "Unexpected \"", token.text, "\" at line ", token.line, ", column ", token.column, "."
  ].join(''));
  ```

---

## IX. Formatting

### Indentation & Layout
- Indentation: **4 spaces**. No tabs.
- Inline comments sit flush after the code they annotate, on the same line where space permits.

---

## X. Generated Output

These rules govern the code baseline emits.

- **ES3 only**: the printer accepts only ES3 node types, so nothing else can reach the output.
- **Line preservation**: every statement is printed on the line it came from. Code a rule adds goes on the same line as the statement it serves. Line preservation wins over the layout rules below when the two conflict.
- **Layout**: otherwise, output follows this guide's spacing, quoting, and indentation rules, so the output reads like the input.
- **JScript hazards**: the printer never emits a named function expression, a function declaration inside a block, a trailing comma, a reserved word as an unquoted property name, or `\v`. It renames `catch` parameters that would collide with a name in the enclosing function. It never emits a comment that starts with `@` (`/*@…` or `//@…`): JScript's conditional compilation runs code written inside such comments, so the printer inserts a space (`/* @…`). The magic comments `//@ sourceURL=` and `//@ sourceMappingURL=` are the exception: a magic comment's marker must follow the `//` or `/*` with no space, so they are written in their current form, `//# …`, which JScript ignores.
- **Library calls stay as written**: calls to spec'd built-ins (`Array.from`, `Promise.resolve`, …) are emitted unchanged; the runtime installs them as globals. Only helpers with no spec'd name are reached through `baseline.*`.

---

## Example Function

The function below demonstrates the rules in combination.

```javascript
// FLAG_WORDS maps each flag name to the directive word it accepts: 'use', 'ban', or 'both'.
// Single-quoted because every name and word is a fixed symbol baseline reasons about.
// Feature names from GRAMMAR.md (e.g. 'generators') are added as 'ban' when baseline.js loads.
var FLAG_WORDS = {
    'strict':           'use'
    , 'module':         'use'
    , 'es3':            'use'
    , 'proposals':      'both'
    , 'bloat':          'ban'
    , 'nanish':         'use'
    , 'assists':        'ban'
    , 'globals':        'use'
    , 'eval':           'ban'
    , 'headers':        'ban'
};

/**
 * Reads the directive strings at the top of a file and returns the flags they set.
 * A directive is a flag when its text is "use NAME" or "ban NAME" and NAME is a
 * flag's. Any other directive is ordinary code and sets nothing: another tool may
 * read its own. As with "use strict", a directive written with escapes or line
 * continuations never matches.
 *
 * @param {Array} directives - the prologue's string tokens, in source order; `.text` is
 *     the raw source between the quotes
 * @returns {object} `{ use: { NAME: true }, ban: { NAME: true } }`
 * @throws {SyntaxError} for a flag's name with the wrong word, or a name that is
 *     both used and banned
 * @example
 * // "use strict"; "ban eval";  →  { use: { strict: true }, ban: { eval: true } }
 */
function readFlags(directives /*:Array*/) /*:object*/ {
    var flags   = { use: {}, ban: {} }
        , index = 0;

    prologue: for(var token, words, word, name, other; index < directives.length; ++index) {
        token = directives[index];
        words = /^(use|ban) ([a-z][a-z0-9-]*)$/.exec(token.text);

        // Not shaped like a flag, or a name that is no flag's: another tool's directive
        if(words == null || !FLAG_WORDS.hasOwnProperty(words[2]))
            continue prologue;

        word  = words[1];
        name  = words[2];
        other = word === 'use'
            ? 'ban'
            : 'use';

        if(flags[other].hasOwnProperty(name))
            throw new SyntaxError([
                "Flag \"", name, "\" is both used and banned (line ", token.line, ")."
            ].join(''));

        switch(FLAG_WORDS[name]) {
            case 'both': {
                flags[word][name] = true
            } break;

            default: {
                if(FLAG_WORDS[name] !== word)
                    throw new SyntaxError([
                        "\"", token.text, "\" at line ", token.line, " is not a flag; did you mean \""
                        , FLAG_WORDS[name], " ", name, "\"?"
                    ].join(''));

                flags[word][name] = true;
            } break;
        } // :prologue | switch FLAG_WORDS[name]
    } // :prologue

    return flags;
}
```
