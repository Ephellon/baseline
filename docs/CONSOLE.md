# The console

Windows Script Host has no `console`. The `console/` folder is one: the WHATWG Console Living Standard (`console.log`, `warn`, `error`, `table`, `group`, `time`, `count`, `assert`, `dir` and the rest), written in ESX and run through baseline, with an inspector that prints values the way Node and browsers do.

## Using it

- **With `run.js`:** do nothing. A file that uses `console` gets it: `cscript //nologo run.js examples\console.js`.
- **Faster start:** compile it once with `cscript //nologo compile.js console`, and again after updating `baseline.js`. `run.js` then uses `console\dist`.
- **From your own module:** `import "./console/console.esx.js";` (the path relative to your file). Importing it installs `globalThis.console` when there is none.
- **From a plain JScript host:** `baseline.importModule("C:\\…\\console\\console.esx.js")` after loading `baseline.js`.
- **COM objects in detail:** also import `console/inspect-com.esx.js`. Without it a COM object prints as `#Object`. With it, a file prints as `#File "C:\…" (12 KiB, A)`, a Dictionary as a Map, and an error from Windows with its HRESULT.

Output goes to standard output, and `error`, `assert`, `warn`, `countReset` and `reportWarning` to standard error. Output redirected to a file takes only the characters of its code page, so a line with others (an emoji, Chinese) is written with each character outside ASCII as an escape, `\u{1F600}`, rather than stopping the script. Colors are SGR escape sequences, which a plain Windows console would show as text, so they are on only where they display: in Windows Terminal, ConEmu, or a terminal that sets `TERM`, or when the registry's `HKCU\Console\VirtualTerminalLevel` is 1. Set `NO_COLOR` to turn them off, or `FORCE_COLOR` to turn them on. A script cannot tell when its output goes to a file, so set `NO_COLOR` for that.

## Files

| File | Holds |
|---|---|
| `console/console.esx.js` | `createConsole(sink, options)`, `hostSink()`, `bufferSink(limit)`, `duration(ms)`, `ERROR_LEVELS`; installs `globalThis.console` when there is none |
| `console/inspect.esx.js` | `inspect(value, options)`, the `describers` registry, `INSPECT` (`Symbol.for('console.inspect')`), `quote(text)`, `isHost(value)` |
| `console/inspect-com.esx.js` | describers for COM objects, `hresult(code)`, `sizeText(bytes)`; import it to register them |
| `console/ansi.esx.js` | SGR sequences: `paint(text, parameters)` (which keeps an outer style across inner resets), `strip`, `visibleLength`, the color and attribute tables, `styleParameters(names)`, `colorParameters(color, background)`, and `cssParameters(css)` for `%c` |

## The console

- **Shape:** a namespace object with the standard's 19 operations as own, writable, enumerable properties; each operation's `length` is 0 and its `name` is the operation's. Detached calls work (`const { log } = console`). The count map, timer table and group stack live in a closure, not on the object.
- **Conversions:** a label of `undefined` is `"default"`, and anything else goes through ToString (a Symbol throws a TypeError). `assert` converts its condition to a boolean. `table`'s `properties` must be iterable, and `dir`'s `options` an object or null, or they throw a TypeError.
- **Formatting** follows §2.1 and §2.2 of the standard. Where it is silent, the console does what browsers and Node do:
  - substituted text is not scanned again, so `("%s", "%d", 5)` prints `%d 5`;
  - `%%` prints `%`, but only when there are two or more arguments;
  - `%s` uses `String()`, and falls back to the inspector when that throws (some COM objects do), so logging never throws;
  - `%o` inspects to depth 4 and `%O` to depth 2;
  - `%c` takes its argument and maps the CSS a terminal can show; with colors off, it prints nothing.
- **Printing:** top-level strings print as they are, other values are inspected, and the parts are joined with spaces. Each group indents its lines by two spaces.

  | Levels | Label | Message color |
  |---|---|---|
  | `warn`, `countReset`, `reportWarning` | `WARNING` on its own line | yellow |
  | `error`, `assert` | `ERROR` on its own line | red |
  | `info` | none | blue |
  | `debug` | none | dark grey |

  The level's color applies to the message's own strings, not to the values inside it.
- **Messages:** `count` prints `label: N`; a missing count prints `Count for "x" does not exist`; a duplicate or missing timer warns `Timer "x" already exists` or `Timer "x" does not exist`.
- **Durations** print as `12.345ms`, `1.234s`, `1:02.345 (m:ss.mmm)` and `1:02:03.456 (h:mm:ss.mmm)`.
- **`table`** draws a box: an `(index)` column (`(iteration index)` for a Map or Set), then the rows' keys in the order first seen, or `properties` in its order, then `Values`. Cells are centered and inspected at depth 0.
- **`trace`** prints `Trace: label` and the stack, or `(stack unavailable)` where errors carry none, as in JScript.
- **`dir`** inspects with the function bodies shown and the caller's options; **`dirxml`** has no DOM to use, so it inspects each item to depth 4.
- **`group`** with no data prints no label line, as in Node; `groupEnd` on an empty stack does nothing; `clear` empties the stack and clears the screen.

### Your own console

`createConsole(sink, options)` makes a console that prints through any sink: an object `{ write(level, text), clear(), colors }`. `hostSink()` is the one for cscript (under `wscript.exe`, which has no standard streams, it is a `bufferSink()`); `bufferSink(limit = 100)` keeps the last messages in memory as `{ level, text }`, which is useful for tests and log files.

## The inspector

`inspect(value, options)` returns a value's description. The options, with their defaults (`DEFAULTS` in `inspect.esx.js`): `depth` 2 (null for all levels), `colors` false, `showHidden` false, `sorted` true, `pretty` false (one member a line when true), `body` false, `docs` false, `maxItems` 10, `maxTypedItems` 16, `maxNamespaceItems` 20, `maxStringLength` 25, `indent` two spaces.

- **Primitives:** strings are quoted with control characters escaped, and a nested string longer than 25 characters is shortened to 10 + `…` + 10. `-0` prints as `-0`, a BigInt as `5n`, a Symbol as `Symbol(desc)`. The `typeof` values `'unknown'` and `'date'` that JScript gives some COM values print as `[unknown]` and as an ISO date.
- **Objects:** keys are sorted (`sorted: false` keeps their order); identifier keys print bare, others quoted, Symbol keys as `[Symbol(x)]`; at most 10 members, then `… N more`. A class instance gets its constructor's name (`Point { x: 1 }`). Accessors show as `[Getter]`, `[Setter]` or `[Getter/Setter]` and are never called. Past the depth limit an object shows as `[Object]`.
- **Cycles** print as `[Circular *1]`, with `<ref *1>` on the object they lead back to.
- **Arrays:** `Array(n) [a, b]`, with runs of holes as `<2 empty items>`. **Typed arrays:** integers in hex, grouped by fours (`Int32Array(2) [#FFFF_FFFE #1234_5678]`), floats in decimal, at most 16 elements.
- **Maps and Sets:** `Map(2) { "a" => 1 }`, `Set(2) { 1, 2 }`; WeakMap and WeakSet show `{ <items unknown> }`.
- **Errors:** `Name: message`, the stack if any, then `{ [cause]: …, [errors]: …, other keys }`.
- **Functions:** `ƒ name(params)`, with `ƒ*` for generators, `async ƒ` and `class Name`. A compiled function's source is the code baseline wrote (CONTRACT D7), so parameter names and annotations show for plain JScript functions only.
- **Promises:** `Promise { <pending> }`, `Promise { value }` or `Promise { <rejected> reason }`, read with `baseline.promiseState`.
- **Namespaces** (`globalThis`, `Math`, `JSON`, `Reflect`, `Atomics`, `console`): `Object [Math] { … }`. **Boxed primitives:** `[Number: 3]`. **Dates:** ISO strings or `Invalid Date`.
- **Extending it:** functions pushed onto `describers` are tried first; each gets a context with `inspect` (for children), `generic` (the standard rules), `tint`, `quote`, `list`, `tooDeep`, `depth` and `settings`. After them, a value's own `[INSPECT](context)` method is used.

## Tests

`node tests\console\run.js [--record] [NAME …]` runs each fixture in `tests/console/fixtures/` under Node and compiled under cscript, and compares the output with `expected/NAME.txt`. Where JScript differs for reasons the console cannot change, the cscript run has its own `expected/NAME.wsh.txt`: compiled source text (D7), prototypes (D14), Symbol and BigInt wrapper objects, and error stacks. Promise states differ the other way: cscript shows them, Node shows `<unknown>`. `com.esx.js` runs under cscript only, with this machine's paths and sizes masked. A failed run's output is saved in an `actual` folder beside `expected`, which git ignores.

## Choices made where the standard leaves room

- Substituted text is not scanned again, and `%%` prints `%`.
- Warnings and errors go to standard error, with their label on a line of its own.
- Object keys are sorted.
- A group with no label prints no label line.
- Function bodies are not syntax-highlighted: a compiled function's body is baseline's output, not the author's code.
