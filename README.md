# baseline

![{ [base line] }](docs/logo.svg)

**Write modern JavaScript, run it on any Windows PC — no installs.**

Every copy of Windows comes with *Windows Script Host*: run a `.js` file with `cscript` and it can rename files, read the registry, drive Excel, talk to WMI, and more. The catch is its JavaScript engine, JScript, which stopped at the 1999 version of the language. No `let` or `const`, no arrow functions, no classes, no template strings, no promises, no `async`/`await`, no `Map`, not even `JSON`.

baseline fixes that. It is one file, `baseline.js`, that you load into a script. It understands JavaScript up to ES2025 (plus a few extras), turns it into code JScript can run, and adds the built-ins JScript is missing.

```js
// tidy.js: add today's date to every .txt file in a folder
const fso = new ActiveXObject("Scripting.FileSystemObject");
const stamp = new Date().toISOString().slice(0, 10);

for(const file of fso.GetFolder(WScript.Arguments.Item(1)).Files)
    if(file.Name.endsWith(".txt") && !file.Name.startsWith(stamp))
        file.Name = `${stamp} ${file.Name}`;
```

```bat
cscript //nologo run.js tidy.js C:\Notes
```

The guide starts with what everyone needs, and each part after it builds on the ones before.

## Contents

- [Getting started](#getting-started)
- [Writing scripts](#writing-scripts)
- [Seeing and stepping through your code](#seeing-and-stepping-through-your-code)
- [What works, and what doesn't](#what-works-and-what-doesnt)
- [When something goes wrong](#when-something-goes-wrong)
- [Making scripts start faster](#making-scripts-start-faster)
- [Every xscript switch](#every-xscript-switch)
- [Windows Script Files](#windows-script-files)
- [Windows Script Components](#windows-script-components)
- [Using baseline from your own script](#using-baseline-from-your-own-script)
- [How it works](#how-it-works)
- [Helping out](#helping-out)

## Getting started

1. **Download** `baseline.js`, `xscript.js` and `run.js`, and put them together in one folder, for example `C:\baseline`. The folders below are optional: add one next to them when you want what it gives.

   | Folder | Gives |
   |---|---|
   | `console` | `console.log`, `console.table` and the rest |
   | `fetch` | `fetch`, for files and web pages; it needs `encoding` too |
   | `crypto` | `crypto.randomUUID`, `crypto.getRandomValues`, `crypto.subtle` (AES, hashes, HMAC, PBKDF2, HKDF, RSA, ECDSA, ECDH, Ed25519, X25519), `atob` and `btoa` |
   | `encoding` | `TextEncoder` and `TextDecoder`, between text and bytes |
   | `domparser` | `DOMParser` and `XMLSerializer`, between HTML or XML text and a tree of nodes |
   | `jsonl` | `JSONL`, for JSON Lines files: one JSON value on each line |
   | `highlight` | your code in color (`xscript //highlight`) |
   | `markdown` | Markdown shown in the console; it needs `console` and `highlight` too |
   | `debugger` | stepping through your code (`xscript //debugger`) |
2. **Write a script.** Save this as `hello.js` (any folder works):

   ```js
   const name = WScript.Arguments.length > 1 ? WScript.Arguments.Item(1) : "world";

   WScript.Echo(`Hello, ${name}!`);
   ```
3. **Run it** from a command prompt.

   > Use `cscript`, not `wscript`: `wscript` shows every line of output in its own pop-up window. **`//nologo`** hides cscript's banner.

   ```bat
   cscript //nologo C:\baseline\run.js hello.js
   cscript //nologo C:\baseline\run.js hello.js Sam
   ```

   It prints `Hello, world!`, then `Hello, Sam!`.

That's all. Nothing is installed, and nothing else on the PC changes. The `examples` folder has more to try: `cscript //nologo run.js examples\2_Tour.js`, a Markdown viewer (`5_Markdown.js`), two small games, `4_Magic-8-Ball.js` and `6_SCP.js` (with a map of its building, `6_SCP.svg`), and blue water poured in the console in Braille dots, `7_Fluid.js`. That one shows the difference between interpreting a file and compiling it: `xscript examples\7_Fluid.js` draws a frame every several seconds, and `xscript //C //R examples\7_Fluid.js`, compiled, about twenty a second, and the line under the picture says which. It follows Yusuke Endoh's fluid simulator from the 2012 International Obfuscated C Code Contest, and like it, is under the CC BY-SA 4.0 license.

**A shortcut:** download `xscript.bat` into the same folder, and it does the typing for you:

```bat
C:\baseline\xscript hello.js Sam
```

That runs a script, as `cscript //nologo run.js` does. Add `C:\baseline` to your PATH and `xscript hello.js` works from any folder. xscript finds `xscript.js` and `baseline.js` in its own folder, so a change to them there takes effect at once. It takes more switches, the way cscript does; the ones to learn first are `//highlight` and `//debugger` ([below](#seeing-and-stepping-through-your-code)) and `//C` ([Making scripts start faster](#making-scripts-start-faster)), and `xscript //?` lists them all.

## Writing scripts

Your script is ordinary modern JavaScript. `run.js` runs it as a **module**: it is in strict mode, it can `import` other files, and it can use `await` at the top level.

### Printing

- `WScript.Echo(text)` prints a line. It is always there.
- `console.log(...)`, `console.table(...)` and the rest work when the `console` folder sits next to `run.js`; `run.js` loads it for any script that uses `console`. See [docs/CONSOLE.md](docs/CONSOLE.md).
- `markdown.print(text)` shows Markdown text in the console, its headings, lists, tables and code in color and its lines fitted to the window, once your script imports `markdown/markdown.esx.js` from the `markdown` folder (which needs the `console` and `highlight` folders beside it). To see a file that way: `cscript //nologo run.js examples\5_Markdown.js README.md`.

### Arguments

Under `run.js`, `WScript.Arguments` holds what `run.js` was given: `Item(0)` is your script's path, and your own arguments start at `Item(1)`. `WScript.Arguments.length` counts them all. (In a plain JScript file you run with `cscript` directly, as in [Using baseline from your own script](#using-baseline-from-your-own-script), they start at `Item(0)` as usual.)

```js
const args = [...WScript.Arguments].slice(1);
```

### Stopping

`WScript.Quit(code)` ends the script at once with that exit code. Timers and promise callbacks still waiting ([below](#waiting-promises-async-timers)) are dropped.

### Windows objects

`new ActiveXObject("…")` works as it always has: `Scripting.FileSystemObject`, `WScript.Shell`, `Excel.Application`, `ADODB.Stream`, and the rest. `GetObject("…")` does too, for objects you connect to rather than create, such as WMI (`GetObject("winmgmts:")`) or an open workbook. Their *collections* (a folder's files, a WMI query's results, a dictionary's keys) work with `for…of`, spread, destructuring and `Array.from`, so the array methods are one step away.

> A collection is walked once, as JScript's `Enumerator` walks it, which is all some allow (a WMI query made with `wbemFlagForwardOnly`). It has no `Symbol.iterator` you can read, though: `files[Symbol.iterator]` is `undefined` ([CONTRACT](docs/CONTRACT.md#6-deviations) D42).

```js
const fso = new ActiveXObject("Scripting.FileSystemObject");
const big = [...fso.GetFolder("C:\\Windows").Files].filter((file) => file.Size > 1e6);

const wmi = GetObject("winmgmts:");
const running = Array.from(wmi.ExecQuery("SELECT Name FROM Win32_Process"), (process) => process.Name);
```

### Text files

> FileSystemObject alone reads the old ANSI code page, so `"café"` can come back as `"cafÃ©"`. Read and write UTF-8 this way, and save your own scripts as UTF-8 too: `run.js` reads them that way.

```js
// Read a UTF-8 file.
const text = baseline.loader("C:\\Notes\\todo.txt");

// Write a UTF-8 file.
function writeText(path, text) {
    const stream = new ActiveXObject("ADODB.Stream");

    stream.Type = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(text);
    stream.SaveToFile(path, 2);
    stream.Close();
}
```

`baseline.loader` drops the byte-order mark `ADODB.Stream` writes, so `JSON.parse(baseline.loader(path))` works on a file `writeText` saved.

### Your script's own folder

`import.meta.url` is your script's full path (a Windows path such as `C:\Scripts\tool.js`, not a `file://` URL), so files kept beside it are easy to find:

```js
const fso = new ActiveXObject("Scripting.FileSystemObject");
const here = fso.GetParentFolderName(import.meta.url);
const settingsPath = here + "\\settings.json";
```

### Other files

A path in `import` is relative to the file that imports it.

```js
// math.js
export const square = (n) => n * n;
```

```js
// main.js
import { square } from "./math.js";

WScript.Echo(square(12));
```

### Waiting: promises, `async`, timers

`setTimeout`, `setInterval`, promises and `async` functions all work. Their callbacks run once your script's top-level code has finished, and `run.js` waits for all of them before it exits. `await` works at the top level.

> `WScript.Sleep(ms)` still works too, but it stops everything, timers included. Wait with a promise instead, as here.

```js
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

WScript.Echo("Counting down…");

for(let n = 3; n > 0; --n) {
    WScript.Echo(n);
    await wait(1000);
}

WScript.Echo("Go!");
```

### Fetching files and web pages

With the `fetch` folder next to `run.js`, `fetch` works as in a browser, for files as well as web addresses:

```js
const settings = await (await fetch("./settings.json")).json();
const page = await fetch("https://example.com/");

WScript.Echo(page.status + " " + (await page.text()).length);
```

A file beside your script is written `./name`, as in `import`; `../`, a full path (`C:\…`) and `file:` URLs work too, and `data:` URLs. Timers and other fetches keep running while an answer comes. See [docs/FETCH.md](docs/FETCH.md).

## Seeing and stepping through your code

**Trying code out:** `xscript //repl` reads code from the console a line at a time. Type `let x = 2`, then `x * 21`, and for each entry it shows the plain JScript the line compiles to, runs it, and prints its value (`42`). What one entry declares stays for the next. An entry goes on over several lines while a bracket, a template or a comment is still open, and `.break` drops it. `.es3` hides or shows the compiled code, `.help` lists the commands, and `.exit` (or Ctrl+Z, then Enter) ends it.

**Seeing your code in color:** `xscript //highlight hello.js` prints `hello.js` with keywords purple, strings green, numbers orange, your names red, classes yellow, functions blue, operators aqua and comments gray, when the `highlight` folder is next to `xscript.js` (without it, the file prints as it is). `xscript //highlight:lines hello.js` numbers the lines down the left side. The colors are at the top of `highlight\highlight.esx.js`, in plain words, to change as you like: change one, save, and run `xscript //highlight highlight\highlight.esx.js` to see it at once. `xscript //C highlight` makes it start faster.

**Stepping through your code:** this needs the `debugger` folder beside `xscript.js`, and runs `.js` source files only: debug the file a compiled copy was made from. `xscript //debugger hello.js` runs `hello.js` interpreted and stops before its first statement, and the inspector opens in a second window: the source with the next line marked, the call stack, each scope's variables, a watch list, and a console that evaluates code where the program stopped. The keys are Chrome DevTools': F8 resumes (or pauses a running program), F10 steps over, F11 into, Shift+F11 out, Ctrl+B sets a breakpoint on the line, Ctrl+G goes to a line, Ctrl+E stops at every exception, F1 lists the rest, and Ctrl+Q closes the inspector and lets the program run on. The program's own output and input stay in the first window. See [docs/DEBUGGER.md](docs/DEBUGGER.md).

## What works, and what doesn't

**Works:** `let` and `const`, arrow functions, classes (with `#private` fields, getters, `static` blocks), template strings, destructuring, spread and rest, default parameters, `?.` and `??`, `for…of`, generators, `async`/`await`, `import`/`export`, labeled loops, `Symbol`, iterators and their helpers, `Map`, `Set`, `WeakMap`, `WeakRef`, `Promise` (with `withResolvers`, `allSettled`, `any`), `JSON`, `Proxy`, `Reflect`, typed arrays and `DataView`, the newer array and string methods (`at`, `flat`, `includes`, `toSorted`, `findLast`, `padStart`, `replaceAll`, `Object.groupBy`, …), regular-expression named groups, lookbehind and `\p{…}`, `using` declarations, BigInt values, and `setTimeout`/`setInterval`/`queueMicrotask`.

**Different from a browser or Node** (the full list, with reasons, is [docs/CONTRACT.md](docs/CONTRACT.md) §6):

| Thing | What happens |
|---|---|
| BigInt arithmetic | `10n + 5n`, `10n * 5n` and `10n < 5n` throw a `TypeError`, unless the statement uses `~=` in place of `=` (`const total ~= 10n * 5n`, an extra below), or the property `~:` in place of `:` (`{ total ~: 10n * 5n }`), and baseline warns of the ones it can see. BigInt values (`-10n` too), `BigInt()`, `===`, `!==`, `toString`, joining to a string (`'total ' + 10n`) and the BigInt methods work. `0n` counts as true in an `if`, so test `n === 0n` instead. |
| `console` | missing unless the `console` folder is next to `run.js` |
| `fetch` | missing unless the `fetch` and `encoding` folders are next to `run.js`; there it reads files, web pages and `data:` URLs, without `Blob` or `FormData` |
| `crypto`, `atob`, `btoa` | missing unless the `crypto` folder is next to `run.js`; there they work, `crypto.subtle` with every algorithm the Web Cryptography draft registers, and the random values are Windows' random GUIDs unless a file says `"use crypto"` ([docs/CRYPTO.md](docs/CRYPTO.md)) |
| `TextEncoder`, `TextDecoder` | missing unless the `encoding` folder is next to `run.js`; there they work, for UTF-8, UTF-16 and windows-1252 (which `latin1` names), but not the other legacy encodings ([docs/ENCODING.md](docs/ENCODING.md)) |
| `DOMParser`, `XMLSerializer` | missing unless the `domparser` folder is next to `run.js`; there they read HTML and XML into a small DOM and write it out again, without a browser's repairs of broken tables and misnested tags ([docs/DOMPARSER.md](docs/DOMPARSER.md)) |
| `JSONL` | not a standard global; with the `jsonl` folder next to `run.js`, it reads and writes JSON Lines text and files ([docs/JSONL.md](docs/JSONL.md)) |
| `Intl`, `structuredClone`, a page's `document` and `window` | missing (they aren't part of the language; Windows objects cover most of what they do) |
| Getters, setters and Symbol keys | work in your code, but plain JScript code and Windows objects can't see them: pass plain data to `ActiveXObject` methods |
| `Object.freeze`, read-only properties | reported (`Object.isFrozen` says true) but not enforced: writes still go through |
| `Object.getPrototypeOf` | answers from the object's constructor, so `Object.create(null)` objects report `Object.prototype` |
| Printing a date | `String(date)` is JScript's form, `Sat Feb 29 12:30:00 MST 2020`; use `date.toISOString()` for the standard one. Reading dates works in the standard form (`new Date('2020-02-29T12:30:00Z')`) and in JScript's. |
| Upper and lower case | `'ß'.toUpperCase()` stays `'ß'` (the standard says `'SS'`); letters outside the common range don't change case. |
| `class List extends Array` | throws a `TypeError`. Subclasses of `Date`, `String`, `Number` and `Boolean` throw when their inherited methods run. Extending `Map`, `Set`, `Error`, `Promise`, `RegExp`, typed arrays and your own classes works. |
| `eval(…)` that sees your local variables | works when interpreted (`run.js` on a source file); `compile.js` refuses it, and suggests `(0, eval)(…)`, `new Function` or `baseline.eval` |
| `with` | not allowed in modules, as in standard JavaScript; `baseline.eval` runs it in a non-module script |
| Speed | interpreted code is many times slower than plain JScript; compiled code is much faster, though code heavy with property reads is still two to three times slower than plain JScript. See [Making scripts start faster](#making-scripts-start-faster). |

**Extras**, which are not standard JavaScript.

> No other tool runs these, so code that uses them runs only with baseline. The pipe, decorators, `enum` and `throw` expressions are TC39 proposals, which may become standard; the others are baseline's own. A file that starts with `"ban proposals";` refuses them all.

| Extra | Example | Means |
|---|---|---|
| Pipe (proposal) | `value \|> f(%) \|> g(%, 2)` | `g(f(value), 2)`; `%` is the value so far |
| Decorators (proposal) | `@logged method() {}` | the current TC39 proposal |
| `enum` (proposal) | `enum Direction { Up, Down }` | a frozen object of named constants, numbered from 0 when no value is given |
| `throw` expressions (proposal) | `value ?? throw new TypeError("needed")` | `throw` where a value goes |
| `.=` (baseline) | `name .= trim()` | `name = name.trim()` |
| Raw strings (baseline) | `@"C:\Temp\new"` | a string whose backslashes stay as typed; `""` inside is one quote |
| `catch` (baseline) | `JSON.parse(text) catch null` | the left side's value, or the right side's when the left side throws |
| `~=` and `~:` (baseline) | `const total ~= price * 3n`, `{ total ~: price * 3n }` | `=` and `:`, with BigInt arithmetic working on their right. A string alone after `~=` is refused, since `~=` was once a raw string: write `= @"…"` |
| Base-36 numbers (baseline) | `0_zz` | 1295 |
| Custom statements (baseline) | `"use gets.bsl";` then `gets(json of catalog) { … }` | statements a `.bsl` library defines, written out as ordinary code when the file is read ([proposals/statements.md](proposals/statements.md)) |

## When something goes wrong

| You see | Try |
|---|---|
| A pop-up window for every line | You ran `wscript`; use `cscript`. |
| `'console' is undefined` | Put the `console` folder next to `run.js`, or use `WScript.Echo`. |
| `'total' is undefined` (a `TypeError`) | A variable that was never declared, often a typo. Check the spelling, or declare it with `let` or `const`. Interpreted code calls it a `ReferenceError`. |
| Numbered lines of your code, and a `^` under one spot | A syntax error: `^` marks where baseline stopped understanding the code, and the message says why, with the file, line and column (`at tour.js:11:21`). The mistake is at that spot or just before it. |
| `Uncaught TypeError: …`, and the run stops | An error nothing caught. `run.js` (and `xscript`) prints it and exits with code 1, so a batch file can check `%errorlevel%`; an error in a timer or a promise callback is printed too, and the rest still runs before the exit. Under `//B`, as with cscript, nothing is shown and the exit code is 0. Catch it with `try` / `catch`, or `.catch(…)` on a promise. |
| `Uncaught (in promise) Error: …` | A promise was rejected, often by an `async` function that threw, and nothing handled it. The rest still runs, and the exit code is 1. Add `.catch(…)` where the promise is made, or `await` it inside `try` / `catch`; a `.catch` added later, from a timer, comes too late. |
| `?` instead of accented or box-drawing characters | The console's code page; output is right when written to a file with `//U`. |
| `Invalid procedure call or argument` when output goes to a file | Add `//U` (`cscript //nologo //U run.js …`) so non-English text can be written. Without it, `console.log` writes such characters as `\u{…}` escapes instead of stopping. |
| Strange characters like `←[33m` | The console is printing colors it can't show. Set `NO_COLOR=1` before running, or turn on `VirtualTerminalLevel` (search for it) to see the colors. |
| `BigInt arithmetic is not supported`, or `Cannot mix BigInt and other types` | Work with Numbers (exact up to 2^53), or keep BigInts for storing and comparing (`BigInt()`, `toString`, `===`). |
| A compiled file behaves differently after an update | Compile it again with the new `baseline.js`. |
| `'baseline' is undefined` | In your own host: the `eval(…)` that loads `baseline.js` must be at the top level of the file, not inside a function. |
| Your timers or `then` callbacks never run | In your own host, call `baseline.drain()` at the end, or pass `{ drain: true }` to `baseline.eval`. |
| `Cannot retrieve referenced URL` | `baseline.js` is too big for a `.wsf` file's `<script src="…">`. Run the `.wsf` file with `xscript`, or load `baseline.js` with `eval`, as `xscript.js` does. |

## Making scripts start faster

`run.js` *interprets* your script: it reads and runs it on the spot. That costs some start-up time and runs slower than plain JScript. For a script you run often or that does a lot of work, **compile** it once.

> A compiled copy doesn't follow its source. A module's copy runs only while it is newer than the module and than `baseline.js`, so after you change a file, **or update `baseline.js`**, the source runs again, more slowly, until you compile again: your own folders, and the `console`, `fetch`, `crypto`, `encoding` and `domparser` folders if you compiled them.

```bat
cscript //nologo C:\baseline\compile.js C:\Scripts\myapp
cscript //nologo C:\baseline\run.js C:\Scripts\myapp\dist\main.js
```

`compile.js` compiles every `.js` file in the folder (or the one file you name) into a `dist` folder beside it, keeping the names, and each module they import by a relative path, in any folder, into the `dist` folder beside that module. `run.js` notices a compiled file and runs it at JScript's own speed.

- **Imports from compiled code:** a copy's first line names the file it was made from, and its imports and `import.meta.url` start from that file's folder, so a copy in `dist` finds modules in other folders, and a module reached two ways is still one module. Each import then runs that module's own copy, while it is up to date, or else its source.
- **What `//C` can't follow:** `import()` of something other than a string, since what it loads is known only when it runs. `//C` prints a note for each one; that module runs from its source, unless you compile it too. A `script:` import names a component, which `//C:wsc` makes. With `xscript.bat`, the same two steps are `xscript //C C:\Scripts\myapp` and `xscript C:\Scripts\myapp\dist\main.js`, and `xscript //C //R C:\Scripts\myapp\main.js` does both for one file. Compile the console and fetch folders the same way, to make scripts that use them start faster: `cscript //nologo compile.js console` and `cscript //nologo compile.js fetch`.

**Or let xscript keep the copies:** `xscript //Cache C:\Scripts\myapp\main.js` compiles the file and each module it imports the first time, and keeps the copies in `%LOCALAPPDATA%\xscript\cache`, or in the folder the `XSCRIPT_CACHE` variable names. Later runs use them again, with nothing to compile, and nothing is written beside your scripts.
- **When a copy is made again:** there is one copy for each file. It is made again when the file's text changes, or when `baseline.js` changes, but not when a statement library it loads (`"use gets.bsl"`) changes: then empty the cache folder.
- **What still runs interpreted:** a file with a top-level `await` or a direct `eval`, which only the interpreter runs. It runs as it is.
- **Making it the default:** `xscript //S //Cache` turns it on for every later run, and `xscript //S` alone turns it off again.
- **What it costs and saves:** reading and hashing each file costs about 20 ms, which shows only on a script that does almost nothing. The first run after `baseline.js` changes also hashes `baseline.js`, about 2 s, once. On one that does a lot, it saves far more: the markdown example takes about 2.5 s with its copies kept, against 10 s interpreted.
- **Where compiled code differs:** in a few rare places, compiled code behaves otherwise than interpreted code. `docs/CONTRACT.md` lists them under the letter C.

**How the compiled code looks:** by default, each statement stays on its source line where it can, so an error's line number points near your code, and your comments are kept. `//O:` (or the `outputFormat` option) chooses another layout:

| `//O:` | Gives |
|---|---|
| `minify` | the smallest file: no comments, no line breaks, only the spaces it needs, shorter names for baseline's own variables and for the runtime functions your code calls most, and `!0` / `!1` for `true` / `false`. Line numbers no longer point at your code. |
| `beautify` | code to read: one statement to a line, indented, with a blank line where yours had one, and your comments. Line numbers follow this layout, not your source. |
| `typify` | your layout: each statement on its own source line, statements you wrote on one line still on one line, your blank lines kept; where compiled code needs more lines than yours, the rest moves down together. |

## Every xscript switch

xscript takes switches the way cscript does, anywhere on the line; `xscript //?` lists them.

> Quote an argument that holds `&`, `|`, `<`, `>` or `^`, or the command prompt acts on it before xscript sees it. `//E` is refused: it would choose the script engine for xscript itself.

| Switch | Does |
|---|---|
| `//R` | run the file, the default; with `//C`, run the compiled copy |
| `//C` | compile instead of running (see [Making scripts start faster](#making-scripts-start-faster)) |
| `//Cache` | run compiled copies of the file and of what it imports, kept in `%LOCALAPPDATA%\xscript\cache` and made again when a file or `baseline.js` changes (see [Making scripts start faster](#making-scripts-start-faster)) |
| `//highlight` | print the file with its syntax in color, instead of running it; every other switch is ignored. `//highlight:lines` numbers its lines too |
| `//debugger` | run the file under baseline's debugger, with the inspector in a window of its own |
| `//repl` | read code from the console an entry at a time, show what it compiles to, and run it (see [Seeing and stepping through your code](#seeing-and-stepping-through-your-code)) |
| `//Stats` | with `//C`: after each file, how big it was before and after, how long compiling took and how many tokens it had (`main.js: 12.4 KB -> 31.0 KB, 85 ms, 2,340 tokens`), and a total for a folder |
| `//T:nn` | stop the script after *nn* seconds |
| `//U` | use Unicode for redirected input and output |
| `//Logo` | show cscript's banner and baseline's (`{ [base line] }`, in rainbow colors when the window shows colors); `//NoLogo`, the default, hides them |
| `//B` | batch mode: errors and prompts show nothing, and the exit code is 0, as with cscript |
| `//I` | interactive mode, the default |
| `//S` | save the switches you give with it that choose how a run goes (`//Cache`, `//Logo`, `//NoLogo`, `//H` and cscript's), for every later run (in `%APPDATA%\xscript\options.txt`); `xscript //S` alone clears them |
| `//O:format` | lay compiled code out as `minify`, `beautify` or `typify` (see [Making scripts start faster](#making-scripts-start-faster)) |
| `//H:WScript` | run with `wscript.exe` this time (output then shows in pop-up windows); `//H:CScript` is the default. Unlike cscript's `//H`, it changes no setting |
| `//D`, `//X` | cscript's debugger switches: allow `debugger` statements, or start the script in the debugger |
| `//Job:id` | run this job of a `.wsf` file (see [Windows Script Files](#windows-script-files)) |
| `//C:wsc` | compile a module into a Windows Script Component, in `dist` (see [Windows Script Components](#windows-script-components)) |

## Windows Script Files

xscript runs a `.wsf` file too, with modern JavaScript in its scripts.

> Plain cscript can't run a `.wsf` file with modern JavaScript in any of its jobs: it compiles every job's scripts, `src=` files included, before it runs one. Run it with xscript. xscript refuses a script in another language (VBScript), `<reference>`, and `<object events="true">`, and `//C` compiles `.js` files only.

```xml
<?xml version="1.0"?>
<job id="main">
  <object id="dict" progid="Scripting.Dictionary"/>
  <resource id="greeting">Hello</resource>
  <script language="JScript" src="lib.js"/>
  <script language="JScript" accent="esx"><![CDATA[
    dict.Add("one", 1);
    WScript.Echo(`${getResource("greeting")}, ${dict.Count}`);
  ]]></script>
</job>
```

- `//Job:id` picks a job. Without it, xscript runs the first job with scripts marked `accent="esx"`, or else the first job.
- A job's scripts run in order and share their globals. When some are marked `accent="esx"`, only those run; otherwise every JScript script runs, as modern JavaScript. `src=` is relative to the `.wsf` file.
- Each `<object>` becomes a global, and `getResource(id)` returns a `<resource>`'s text.

## Windows Script Components

A component written as a `.wsc` file imports with `script:`, as `GetObject("script:…")` would load it.

> The import is the component object itself, so only a default import works: `import Proxy from …`. Named imports (`import { start } from …`) are refused, since a COM object can't list its methods. The component is loaded once, and every file that imports it gets the same object; call `GetObject` yourself for a fresh one.

```js
import Proxy from "script:NaCl/Proxy.wsc";
import Second from "script:NaCl/pack.wsc#Second";   // one component of a package

Proxy.start();
```

- The path is relative to the file that imports it, as for other imports; `#id` picks one component of a package (without it, the first). The component need not be registered.
- Compiling keeps the path pointing at the same file: a copy compiled into `dist` imports `script:../NaCl/Proxy.wsc`.

**Making a component:** `xscript //C:wsc NaCl\tools.js` compiles a module into `NaCl\dist\tools.wsc`, which any script can load, whether modern or plain JScript.

> The component loads `baseline.js` itself, about 0.3 seconds for each one you create: the file the `BASELINE_JS` environment variable names, or else the `baseline.js` that compiled it, by its full path. A component can't hold baseline (Windows stops loading a `.wsc` at about 512 KB), and can't tell where it is. So compile it again after moving or updating baseline, or set `BASELINE_JS` on another PC. A `default` export is refused (`component.default` is a syntax error in JScript), and so is a name that is not a plain identifier.

```js
// NaCl\tools.js
export * as Sandom from "./sandom.js";   // a component with the id Sandom, offering sandom.js's exports
export * as Proxy from "./proxy.js";
export function ping() { return "pong"; } // the module's own exports: a component named tools
```

- An exported function becomes a method. One that returns a promise, such as an `async` function, waits for it, so the caller gets the value.
- An exported class becomes a method that makes an instance: `component.Counter(5)`. Any other value is a property to read.
- Nothing is registered: `script:` and `GetObject("script:…")` load it as it is. Its `<registration>` gives a ProgID and a fixed ClassID, should you register it with `regsvr32` yourself.

## Using baseline from your own script

`run.js` and `compile.js` only hand their work to `xscript.js`, which is short; you can do what it does in a script of your own.

> Load `baseline.js` with `eval` at the **top level** of a plain `.js` file. Inside a function it would not become a global.

```js
// host.js, a plain JScript file: cscript //nologo host.js
var fso = new ActiveXObject("Scripting.FileSystemObject");

eval(fso.OpenTextFile("C:\\baseline\\baseline.js").ReadAll());

// Run modern code from a string, and get its last value.
var total = baseline.eval("[1, 2, 3].map((n) => n * 10).reduce((a, b) => a + b)");

WScript.Echo(total);   // 60

// Compile modern code to plain JScript, to save or to run with eval.
var compiled = baseline("const greet = (name) => `Hi, ${name}`; WScript.Echo(greet('Ada'));");

eval(String(compiled));   // Hi, Ada

// Run code with a timer, and its timers and promise callbacks, before going on.
baseline.eval("setTimeout(() => WScript.Echo('later'), 100)", { drain: true });   // later

// Run timers and promise callbacks that other code left waiting.
baseline.drain();
```

| Call | Does |
|---|---|
| `baseline(source, options)` | Compiles modern JavaScript, with the extras, to ES3. Returns a String of the compiled code, which also carries `.output` (the same text), `.precompiled` (true when `source` was already compiled; it is returned unchanged), `.flags`, `.features`, `.warnings` (the compiler's, each `{ message, line, column, path }`), `.abstractSyntaxTree` and `.transformingTook` (milliseconds). |
| `baseline.eval(source, options)` | Runs modern JavaScript without compiling it to text, and returns the value of its last statement. With `use: ['module']` and top-level `await`, it returns a promise. Its timers and promise callbacks wait for `baseline.drain()`, unless you pass `drain: true`. |
| `baseline.importModule(path)` | Loads a module file with its imports, runs it once, and returns its exports. A compiled file runs natively. Read an export from plain JScript with `baseline.get(exports, "name")`, not `exports.name`. |
| `baseline.loader(path)` | Reads a file as UTF-8. Imports read through it; replace it to load files your own way. |
| `baseline.compiledCopy(path)` | Names a compiled copy to run in place of a module's file, or `null` to run the file. There is none by default; xscript sets one that gives a module's copy in the `dist` folder beside it, while that copy is newer than the module and than `baseline.js`. |
| `baseline.warn(warning)` | Shows a warning the compiler gives (BigInt arithmetic outside `~=` and `~:`) on cscript's standard error. Replace it to show warnings your own way, or to drop them. |
| `baseline.drain()` | Runs every waiting promise callback and timer, until none are left. |
| `baseline.wait(promise)` | Runs callbacks and timers until the promise settles, then returns its value (or throws its reason). |
| `baseline.globalEval(code)` | Runs plain ES3 code at global scope. |
| `baseline.promiseState(promise)` | `{ state: 'pending' }`, or `{ state: 'fulfilled' / 'rejected', value }`. |
| `baseline.uncaughtErrors()` | How many errors from promise callbacks and timers, and promises rejected with nothing to handle them, `baseline.drain()` has printed and carried on past. Check it after draining, as `run.js` does for its exit code. |
| `baseline.debug` | Stops code `baseline.eval` runs before a statement, for a debugger: `attach(controller)` with a `paused(event)` that answers `'into'`, `'over'`, `'out'` or `'continue'`, then `setBreakpoint(path, line, condition)`, `pause()` and `pauseOnExceptions(mode)`, where `mode` is `'uncaught'`, `'all'` or `'none'`. The event gives the call stack (`frames`), each frame's `scopes(index)`, and `evaluate(index, code)` in that scope; for an exception, `uncaught` says whether nothing will catch it. Only code that starts after `attach` stops. |
| `baseline.legacyStatics` | Set it to `true` when your own JScript reads `RegExp.$1`, `RegExp.lastMatch` or the other legacy statics after a match. Code that baseline compiles or runs turns it on by itself when it can read them. |
| `baseline.version` | The version string. |

**Options** (all optional): `{ use: [...], ban: [...], path: "C:\\…\\file.js", output: "C:\\…\\dist\\file.js", outputFormat: "minify", drain: true }`.
- `path` says where the code came from, so its relative `import`s can be found.
- `output` says where you will write the compiled copy, so that its header can name its source (`| from ../main.js`): the copy's imports, `script:` ones too, and its `import.meta.url` then start from the source's folder.
- `outputFormat` is `"minify"`, `"beautify"` or `"typify"` (see [Making scripts start faster](#making-scripts-start-faster)).
- `drain`, for `baseline.eval` only, runs the code's timers and promise callbacks before the call returns, as `baseline.drain()` would right after. When the code throws, nothing more runs: the error comes first, and the timers wait for your own `baseline.drain()`. `baseline()` refuses it, since compiled code drains at its end by itself.

The most useful flags:

| Flag | Does |
|---|---|
| `use: ['module']` | Treat the code as a module (otherwise it is one only when it has `import` or `export`). |
| `ban: ['proposals']` | Refuse the extras. |
| `use: ['globals']` | A compiled script's top-level declarations become global variables, even when your host runs it inside a function. |
| `ban: ['headers']` | No `/* @baseline … */` header, so the output is not recognized as compiled. |
| `ban: ['assists']` | Smaller, faster compiled output, without a few safety checks for rare cases (Symbol `toString`, `Proxy`, `Symbol.toPrimitive`). |

A file can set flags itself with directives at its top: `"use module";`, `"ban proposals";`. The full list is in [docs/CONTRACT.md](docs/CONTRACT.md) §4.

**Errors:** bad code throws a `SyntaxError` with the line and column. Code baseline can't compile the way it was asked throws `baseline.UnsupportedError`, and the message says what to do. `baseline.InternalError` means a bug in baseline; please report it.

## How it works

baseline reads your code with a full ES2025 parser, then either rewrites it into the 1999 dialect JScript runs (*compiling*) or runs it directly in an interpreter (*interpreting*). Features JScript can't express natively, such as getters, Symbols and generators, go through a small runtime that compiled code calls into. The same runtime supplies the missing built-ins (`Promise`, `Map`, `JSON`, typed arrays, …), written to the ECMAScript specification.

The details, for the curious. These documents call modern JavaScript (ES2025) **ESX**, and the extras **the additions**:

- [docs/CONTRACT.md](docs/CONTRACT.md): exactly what baseline promises, every known difference from the specification, and why.
- [docs/GRAMMAR.md](docs/GRAMMAR.md): the language it accepts and the extras.
- [docs/PROOF.md](docs/PROOF.md): how each feature is translated, and why the translation is right.
- [docs/CONSOLE.md](docs/CONSOLE.md): the console and its inspector.
- [docs/FETCH.md](docs/FETCH.md): fetch, and how closely it follows the standard.
- [docs/CRYPTO.md](docs/CRYPTO.md): crypto, atob and btoa, where the random values come from, and what could come next.
- [docs/ENCODING.md](docs/ENCODING.md): TextEncoder and TextDecoder, and the encodings they know.
- [docs/DOMPARSER.md](docs/DOMPARSER.md): DOMParser and XMLSerializer, what they build, and where they differ from a browser.
- [docs/JSONL.md](docs/JSONL.md): JSONL, for JSON Lines text and files.
- [docs/DEBUGGER.md](docs/DEBUGGER.md): the debugger, its window and keys, and what stops.
- [docs/COVERAGE.md](docs/COVERAGE.md): which tests exercise each built-in.

## Helping out

Bug reports, fixes and new features are welcome. The tests need [Node.js](https://nodejs.org) (as the reference) and Windows (for `cscript`):

```bat
node tests\run.js
node tests\console\run.js
node tests\fetch\run.js
node tests\crypto\run.js
node tests\encoding\run.js
node tests\domparser\run.js
node tests\jsonl\run.js
node tests\markdown\run.js
node tests\tools\docs-check.js
```

[tests/README.md](tests/README.md) explains the test suite and how to write a test, and [docs/STYLEGUIDE.md](docs/STYLEGUIDE.md) how `baseline.js` itself is written: hand-written ES3, so that it runs on JScript as it is. [AGENTS.md](AGENTS.md) gathers both halves for coding agents: using baseline, and changing it, with which check to run after which change.

Ideas for new syntax start as proposals: one Markdown file each in [proposals/](proposals/README.md), with examples, the plain JavaScript it would stand for, its restrictions and its known problems. None of them is built yet.

baseline is under the [MIT License](LICENSE).
