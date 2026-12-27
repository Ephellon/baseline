# Proposals

Forms that baseline might add to the language it accepts, one self-contained file each. Nothing here is implemented. A proposal becomes part of baseline only when it is built: then its grammar moves into `docs/GRAMMAR.md` §5–§6 as one of the additions, its meaning and any deviation into `docs/CONTRACT.md`, its lowering rule into `docs/PROOF.md`, and it gets fixtures. Until then, every form in this folder is a `SyntaxError`.

This folder holds baseline's own ideas only. TC39 proposals that baseline supports are described in `docs/GRAMMAR.md`; one that baseline might support later belongs in an issue, not here.

| Proposal | Kind | Status |
|---|---|---|
| [`enum` loops](enum-loops.md) | a helper, then syntax: `for (const file of enum files)` | planning, in three phases |
| [`enum` declarations](enum.md) | syntax: `enum Direction { Up, Down }` | planning |
| [`native` functions](native.md) | syntax: `native function f() {}` | planning |
| [`implements`](implements.md) | syntax: a checked promise to use a value | planning |
| [JSONL](jsonl.md) | library: JSON Lines helpers | planning |
| [`final`](final.md) | syntax: `this.x = final x`, and the `"ban stowaways"` flag | planning |
| [Fallbacks for expressions that throw](try-fallback.md) | syntax: `const hasStdIn = !!WScript.StdIn catch false` | planning |
| [Raw string literals](raw-strings.md) | syntax: `const temp = @'C:\temp\'`, in place of `~=` and `~:` | planning |
| [`~=` for BigInt arithmetic](bigint-statements.md) | syntax: `const b ~= 24n + 45n`, the spec's operators in one statement | draft |
| [`abstract`](abstract.md) | syntax: `abstract class Animal {}` | deferred |
| [`~=` as catch assignment](catch-assign.md) | syntax: `theme ~= readTheme(path)`, keeping `theme` when it throws; `~:` with it | deferred |
| [`protected`](protected.md) | syntax: `protected function log() {}` | deferred |
| [`~:` and raw initializers](raw-property.md) | notes: `{ temp ~: 'C:\temp\' }`, replaced by raw string literals | not planned |
| [Pipe assignment](pipe-assign.md) | notes: `path \|>= normalize(%)`, in place of `.=`, which stays | not planned |
| [`synchronized`](synchronized.md) | notes only | not planned |
| [`transient`](transient.md) | notes only | not planned |
| [`volatile`](volatile.md) | notes only | not planned |

A proposal moves through these statuses:

- **draft:** written, with its open questions listed;
- **planning** (phase 0): its open questions are decided, and the decisions are recorded in the file, but nothing is built. A proposal built in steps names its phases;
- **building:** a phase is being built;
- **built:** it is part of baseline, and its file says where it is documented now;
- **deferred:** written down and set aside; its open questions wait until it is picked up;
- **not planned:** notes, kept so the idea is not lost.

Where several words describe one declaration, `protected` comes first, then `native` or `abstract`, then the declaration's own words (`async`, `static`, `get`, `set`): `protected native async function* log() {}`.

## What a proposal contains

Each file has the same sections, so they can be compared:

- **Summary:** what it is, in a sentence or two.
- **Motivation:** the problem it solves, and what people write today.
- **Syntax** and **Meaning:** the form, and what it does, in spec terms where it can be.
- **Examples.**
- **Vanilla equivalent:** the same program in plain JavaScript, or in plain JScript where the form is about Windows Script Host. This is what baseline would compile the form to, near enough to run.
- **Restrictions:** what the form refuses, as early errors where possible.
- **Known issues:** what is wrong with it, or could go wrong, including collisions with TC39's plans.
- **Decisions:** the open questions that have been answered, each with its answer and date. The rest of the file is written to agree with them.
- **Open questions:** what still has to be decided before it is built.

## Rules every proposal keeps

- **No existing program changes meaning.** A new keyword is either a reserved word in a position where it is a `SyntaxError` today (`enum`), or a contextual word in a position no valid program uses, such as `native` followed by `function` on the same line (as `async` is).
- **The output stays ES3**, as everything baseline emits does (`docs/GRAMMAR.md` §10).
- **Both engines agree.** `baseline.eval` must give the same result as compiled code.
- **ESX wins.** If TC39 standardizes a form that collides with one of these, the standard's meaning is what baseline accepts, and the proposal changes or is withdrawn.
- **`"ban proposals"` bans them**, once built, with the other additions.
