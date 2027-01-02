# Proposals

Ideas for new things baseline could let you write, one file each. A proposal describes a form, what it would do, and what it would be compiled to, so it can be discussed before anyone builds it. Most of them are not built; the table says which are. Until a proposal is built, writing its form is a `SyntaxError`, as it is in standard JavaScript.

When one is built, it moves into the main documents: its grammar into `docs/GRAMMAR.md` §5–§6, as one of baseline's additions, what it means and any way it differs from the standard into `docs/CONTRACT.md`, and how it is compiled into `docs/PROOF.md`. It also gets fixtures, the test programs in `tests/fixtures/`.

This folder holds baseline's own ideas only. Proposals from TC39, the committee that decides what JavaScript becomes, are described in `docs/GRAMMAR.md` when baseline supports them; one that baseline might support later belongs in an issue, not here.

| Proposal | What it is | Status |
|---|---|---|
| [`"use crypto"`](use-crypto.md) | a flag: random values from a cryptographic generator, for the whole run | built |
| [`"use spec"`, a conformance group](conformance.md) | a flag group: the standard's behavior wherever baseline can buy it back | built, with its first member |
| [`"use powershell"`](use-powershell.md) | a flag: the `crypto` folder's slowest work, such as making an RSA key, done by .NET in one PowerShell process | built |
| [Custom statements](statements.md) | syntax: `gets(json of catalog) { … }`, from a `"use gets.bsl"` library | planning: phase 1 next to build; phase 2 draft |
| [`enum` declarations](enum.md) | syntax: `enum Direction { Up, Down }` | built |
| [`implements`](implements.md) | syntax: a checked promise to use a value | draft: two upgrades open |
| [JSONL](jsonl.md) | library: JSON Lines helpers | built |
| [`x = \|> …`, a pipe from the target](pipe-target.md) | syntax: `path = \|> normalize(%)` | draft |
| [Fallbacks for expressions that throw](try-fallback.md) | syntax: `const hasStdIn = !!WScript.StdIn catch false` | built; its statement form, planning |
| [Raw string literals](raw-strings.md) | syntax: `const temp = @'C:\temp\'` | built |
| [`~=` and `~:` for BigInt arithmetic](bigint-statements.md) | syntax: `const b ~= 24n + 45n`, `{ kib ~: 2n ** 10n }`, the standard's arithmetic in one statement or property | built |
| [Catch assignment](catch-assign.md) | syntax: keeping a target when its new value throws, drafted as `theme ~= readTheme(path)`; `~=` is BigInt arithmetic's now, so it needs another spelling | deferred |
| [`protected`](protected.md) | syntax: `protected function log() {}`, which reads `[native code]` as text | deferred |
| [Raw initializers](raw-property.md) | notes: raw strings in more places, drafted with `~:`, which is BigInt arithmetic's now; raw string literals do it | not planned |
| [`volatile`](volatile.md) | notes: `export volatile name`, and `const volatile safeGlobal = globalThis` | not planned |
| [`abstract`](abstract.md) | syntax: `abstract class Animal {}` | dropped, for `protected` |
| [`enum` loops](enum-loops.md) | a helper, then syntax: `for (const file of enum files)` | dropped, for `for…of` (D42) |
| [`final`](final.md) | syntax: `this.x = final x`, and the `"ban stowaways"` flag | dropped, for `const` |
| [`native` functions](native.md) | syntax: `native function f() {}` | dropped, for `protected` functions |
| [Pipe assignment](pipe-assign.md) | notes: `path \|>= normalize(%)` | dropped, for [`x = \|> …`](pipe-target.md) |
| [`synchronized`](synchronized.md) | notes only | dropped |
| [`transient`](transient.md) | notes only | dropped, for `volatile` |

What each status means:

- **draft:** written, with questions still open;
- **planning:** every question is answered, and the answers are written in the file, but nothing is built yet. A proposal built in steps names its phases;
- **building:** a phase is being built;
- **built:** it is part of baseline, and its file says where it is documented now;
- **deferred:** written down and set aside; its open questions wait until someone picks it up;
- **not planned:** notes, kept so the idea is not lost;
- **dropped:** set aside for good, usually in favor of another form, which the table and the file name; kept so the idea and its reasons are not lost.

Where several words describe one declaration, `protected` comes first, then `native` or `abstract`, then the declaration's own words (`async`, `static`, `get`, `set`): `protected native async function* log() {}`.

## The words these files use

- **JavaScript, ECMAScript, the spec.** JavaScript's official name is ECMAScript, and the document that defines it is ECMA-262, "the spec". Its sections are cited as `§13.15.2`; baseline cites the 2025 edition (ES2025).
- **JScript, Windows Script Host, cscript.** JScript is the JavaScript engine built into Windows, from the late 1990s: it knows ES3, the 1999 edition, and little after it. Windows Script Host runs JScript files; `cscript` is its console program.
- **ES3, ESX.** ES3 is the language JScript runs. ESX is what baseline reads: standard JavaScript as of ES2025, plus baseline's additions, such as the pipe (`|>`) and the forms in this folder once they are built.
- **Compile, lower.** baseline compiles ESX to ES3 that JScript can run. "Lowers to" means "is compiled to": each new form becomes older code that does the same thing.
- **The vanilla equivalent.** The same program written in plain JavaScript, or plain JScript, without the new form: what a script has to write today, and about what baseline would compile the form to.
- **COM, ActiveX.** The way Windows programs offer their objects to scripts: `new ActiveXObject('Scripting.FileSystemObject')` gives an object for the files on disk. A COM collection, such as a folder's files, is a list of such objects; it is not a JavaScript array.
- **A `SyntaxError`, an early error.** A `SyntaxError` is the error for code that is not valid JavaScript. An early error is one found before the program starts, when it is read, so no line of it runs.
- **A binding.** A name together with the value it holds: `const x = 1` makes the binding `x`.
- **A property, a descriptor.** A property is a name on an object, as `x` is in `point.x`. Its descriptor says what it holds and whether it can be changed, deleted or listed.
- **Iterable, iterator.** An iterable is something `for…of` can walk, such as an array; it hands out an iterator, which gives the items one at a time.
- **A reserved word, a contextual word.** A reserved word, such as `enum`, can never be a variable's name. A contextual word, such as `async`, is a keyword only in some places and an ordinary name everywhere else.
- **A flag.** A directive at the top of a file, such as `"use strict"` or `"ban assists"`, that changes how baseline reads the file (`docs/CONTRACT.md` §4).
- **The grammar.** A Syntax section writes the form in the spec's notation: `ForInOfStatement :` is followed by the ways to write one, a name in italics in the spec (here, a name like `UnaryExpression`) stands for any piece of that kind, and `[In, Yield, Await]` are details the spec tracks, which a reader can skip.

## What a proposal contains

Each file has the same sections, so they can be compared. The plain parts come first; the exact rules follow them.

- **Summary:** what it is, in plain words, with an example.
- **Motivation:** the problem it solves, and what people write today.
- **Examples.**
- **Syntax** and **Meaning:** the exact form, and exactly what it does, in the spec's terms where it can be.
- **Vanilla equivalent:** the same program in plain JavaScript, or in plain JScript where the form is about Windows Script Host. This is what baseline would compile the form to, near enough to run.
- **Restrictions:** what the form refuses, as early errors where possible.
- **Known issues:** what is wrong with it, or could go wrong, including collisions with TC39's plans.
- **Decisions:** the questions that have been answered, each with its answer and date. The rest of the file is written to agree with them.
- **Open questions:** what still has to be decided before it is built.
- **History:** how the proposal got here: the forms first put, the alternatives not taken, and what it replaced. It comes last, since the rest of the file says where things stand now.

## Rules every proposal keeps

- **No existing program changes meaning.** A new keyword is either a reserved word in a position where it is a `SyntaxError` today (`enum`), or a contextual word in a position no valid program uses, such as `native` followed by `function` on the same line (as `async` is).
- **The output stays ES3**, as everything baseline emits does (`docs/GRAMMAR.md` §10).
- **Both engines agree.** baseline runs a program two ways, compiled or interpreted by `baseline.eval`, and both must give the same result.
- **ESX wins.** If TC39 makes a form standard that collides with one of these, the standard's meaning is what baseline accepts, and the proposal changes or is withdrawn.
- **`"ban proposals"` bans them**, once built, with the other additions.
