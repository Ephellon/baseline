# The debugger

Windows Script Host's own debugger needs Visual Studio, and it would step through the code baseline compiled, not yours. The `debugger/` folder is one for the code you wrote: `xscript //debugger FILE` runs FILE interpreted, stops before its first statement, and opens an inspector in a second window, laid out as Chrome's Sources panel is. Your program keeps the window you started it in, for its own output and input.

## Using it

```bat
xscript //debugger examples\1_Hello.js
```

- **The first stop** is before the program's first statement, so breakpoints can be set before anything runs. F8 runs it from there.
- **When the program ends,** the status line says how (its value, or the error nothing caught), and the inspector stays open for a last look. Ctrl+Q closes it.
- **Ctrl+Q while the program runs or is stopped** closes the inspector and lets the program run on without the debugger. Closing the inspector's window does the same; a program stopped then goes on ten seconds later.
- **Only source files:** `//debugger` refuses a `.wsf` file and a compiled copy (debug the file it was made from), and it does not go with `//C`. cscript's `//D` and `//X` keep their meaning: they start Windows' script debugger, if one is installed.
- **What it needs:** the `debugger`, `console` and `highlight` folders beside `xscript.js`, and `powershell.exe`, which reads the keys. The first run after a change to `baseline.js` or the inspector prints "Preparing the inspector" for a few seconds while it compiles itself.

## The window

![The inspector in Windows Terminal, paused on a breakpoint: the source with the stopped line highlighted, Watch, Call Stack, and Scope (which has the focus) with an array unfolded, and the Console below](images/debugger.png)

The same layout as text, stopped in one of the tests' programs (`tests/debugger/fixtures/shop.js`):

```
 ⏸ Paused on a breakpoint at shop.js:6   F8 go/pause  F10 over  F11 into  Shift+F11 out  Ctrl+B brea
┏ shop.js ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓┌ Watch ───────────────────────────────┐
┃  1  // A program for tests/debugger: a call with a loop, ┃│+ Enter adds an expression            │
┃  2  const shop = { name: 'corner', items: [{ name: 'tea',┃└──────────────────────────────────────┘
┃  3  function total(list) {                               ┃┌ Call Stack ──────────────────────────┐
┃  4      let sum = 0;                                     ┃│▶ total  shop.js:6                    │
┃  5      for(const item of list)                          ┃│  (module)  shop.js:9                 │
┃● 6▶         sum += item.price;                           ┃│                                      │
┃  7      return sum;                                      ┃└──────────────────────────────────────┘
┃  8  }                                                    ┃┌ Scope ───────────────────────────────┐
┃  9  const bill = total(shop.items);                      ┃│▼ Block                               │
┃ 10  try {                                                ┃│  ▶ item: { name: "tea", price: 3 }   │
┃ 11      JSON.parse('{ broken');                          ┃│▼ Local                               │
┃ 12  } catch(error) {                                     ┃│    this: undefined                   │
┃ 13      shop.error = error.message;                      ┃│  ▶ list: Array(2) [[Object], [Object]│
┃ 14  }                                                    ┃│    sum: 0                            │
┃ 15  bill * 2;                                            ┃│▶ Module                              │
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛└──────────────────────────────────────┘
┌ Console ─────────────────────────────────────────────────────────────────────────────────────────┐
│> sum * 2                                                                                         │
│0                                                                                                 │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **The status line:** stopped (⏸, and why), running (▶) or over (■), then the main keys, in yellow. While the program runs and has sent nothing for three seconds, it adds "busy, or waiting for its own input"; with every breakpoint deactivated, "breakpoints off".
- **The pane with focus** has a heavy border, drawn in the colors of the rainbow. Tab moves to the next pane.
- **Sources:** the script, in color, with ● on a breakpoint's line (◆ for one with a condition, ○ gray while it is disabled or deactivated) and ▶ on the line the program stopped at. Left and Right show the other scripts it has loaded.
- **Watch:** expressions, each evaluated again at every stop, in the frame selected in Call Stack.
- **Call Stack:** the calls that led to the stop, the newest first. Selecting one shows its line in Sources and its scopes in Scope, and the Console then evaluates there.
- **Scope:** the selected frame's scopes, innermost first: Block, Catch, With, Local (with `this`), Closure, Module, Script and Global. An object unfolds into its own properties; a getter shows as `(...)` until Enter calls it.
- **Console:** code to evaluate in the selected frame, as if written there: it reads and changes the program's variables, and Scope and Watch then show what it changed, the objects unfolded there staying so. Up and Down recall what you typed before. It also shows what the debugger has to say: an evaluation's error, the program's end.

The window takes its size from the console, and draws again when the console is resized.

## Keys

The keys are Chrome DevTools' own, its default shortcuts. F1 shows them, each line's keys in yellow and the words to notice in bold.

| Key | Does |
|---|---|
| F8, Ctrl+\ | resume, or pause while the program runs |
| F10, Ctrl+' | step over: stop at the next statement in this function, or in its caller once it returns |
| F11, Ctrl+;, F9 | step into: stop at the next statement, inside a call too (F9 is DevTools' "Step") |
| Shift+F11, Ctrl+Shift+; | step out: stop in the caller, after this function returns |
| Ctrl+G | go to a line in Sources: type its number in the Console (`12`, or `:12:5` as DevTools takes it), then Enter |
| Ctrl+B | set or clear a breakpoint on the line marked in Sources |
| Ctrl+Alt+B | a breakpoint with a condition, typed in the Console: it stops only when the condition is truthy |
| Ctrl+Shift+B | disable the breakpoint on the line, keeping it, or enable it again |
| Ctrl+F8 | deactivate every breakpoint at once, or activate them again; `debugger;` still stops |
| Ctrl+E | stop at exceptions: the uncaught ones, then every one, then none again, in turn (this window's own) |
| Ctrl+., Ctrl+, | the next call frame (the caller), or the previous one |
| Escape, Ctrl+` | to the Console and back |
| Ctrl+L | clear the Console |
| Tab, Shift+Tab | the next pane, or the one before |
| Up, Down, PageUp, PageDown, Home, End | move in the pane |
| Left, Right | in Sources, the other scripts; in Scope, fold and unfold |
| Enter | in Scope, unfold, or call a getter; in Watch, add or edit an expression; in the Console, evaluate |
| Delete | in Watch, remove the expression |
| F1, or `?` outside the Console | the keys; in a window too short for them, Up, Down, PageUp, PageDown, Home and End scroll them; any other key closes them |
| Ctrl+Q | close the debugger; the program continues without it (this window's own) |

The punctuation keys are named by where they are on a US keyboard, as DevTools names them. DevTools' keys for selected text (Ctrl+Shift+E, Ctrl+Shift+A) have no match here: Sources marks a line, not text.

In Windows Terminal, F11 is the terminal's own key for full screen, and Ctrl+, opens its settings: unbind them in its settings, or use F9 or Ctrl+; and the Call Stack pane instead. xscript opens the inspector with `start`, in Windows' default terminal app, so this matters only where that is Windows Terminal, or another terminal that hosts consoles. In such a window the top line names F9 for step into, and the help shows F11 and Ctrl+, dimmed, with a note. `keys.ps1` tells such a window by its console window, a stand-in of class `PseudoConsoleWindow`, since a window Windows hands to the terminal has no `WT_SESSION`.

## What stops

- **Statements:** a stop comes before an expression, a declaration (`let`, `const`, `var`, `class`), `return`, `if`, a loop, `throw`, `try`, `switch`, `break`, `continue`, `with` or `debugger`. A block and a label stop at what they hold; a function declaration and an `import` do not stop. A `for` loop stops once, at the loop, not again at its first part.
- **Breakpoints** stop at the first statement that starts on their line, each time it runs. A line with no statement starting on it never stops. A breakpoint's path matches in any case, as Windows' file names do.
- **`debugger;`** stops there, as a breakpoint would.
- **Exceptions,** as Ctrl+E sets them: none, the uncaught ones (DevTools' "Pause on uncaught exceptions"), or every one. A stop comes at the statement that threw (a `throw`, or one whose call threw), before anything catches it, and the status line says when nothing will. Whether something will is judged where the value is thrown, as DevTools judges it. It is caught by a `try … catch` or a `catch` operator around it, in its function or in any call below it on the stack. Where a promise takes the throw (an async function's, a `then` handler's, an executor's), it is caught when that promise is handled: a handler such as `.catch()`, or an `await` inside a `try`, before the async function's first `await` or after it. A value thrown again out of a `catch` or a call stops once.
- **A pause** (F8 while running) stops at the next statement. A program waiting in a host call (`WScript.StdIn.ReadLine()`, `WScript.Sleep`, a slow COM call) stops once the call returns.
- **What runs:** the file, the source modules it imports, `baseline.eval` code, and the timers and promise callbacks that run after the file's last statement, until the event loop is empty. Compiled code does not stop, nor does code loaded before the program started: a module's `dist` copy, and the `console`, `fetch` and `crypto` that xscript loads for the program, and stepping into one of their functions steps over it.

## How it works

`xscript //debugger FILE` makes a session folder in `%TEMP%\baseline-debugger`, starts the inspector's window, and runs FILE in its own window under `baseline.debug`, the interpreter's debug core ([Your own debugger](#your-own-debugger), and the README's [Using baseline from your own script](../README.md#using-baseline-from-your-own-script)). The two sides talk through the folder: each message is a file of JSON, written beside its name and then renamed, so the other side never reads half of one, and each side writes a heartbeat file every second. The side that finishes last deletes the folder, and xscript deletes folders more than two days old that a closed window left.

- **The program's side** (`debugger/program.esx.js`) waits up to a minute for the inspector, then runs the file. At each stop it sends where the program is, and answers what the inspector asks until it says how to go on: a frame's scopes, an object's properties, a getter's value, an evaluation, a script's source. Objects go by number, an object sent again keeping its number, good while the program stays stopped. The header of `program.esx.js` lists the messages.
- **The inspector's side:** `powershell -File debugger\keys.ps1` reads the keys, one at a time, and writes each one's name on a line, with `tick` ten times a second and the window's size when it changes; `cscript debugger\inspector.js` reads those lines, runs `debugger/window.esx.js`, which takes the program's messages, and draws `debugger/inspector.esx.js` on the console's alternate screen, rewriting only the lines that changed.
- **Speed:** the program runs interpreted, about a quarter slower under the debugger than without it; a program that is not debugged pays nothing for it. The inspector runs compiled: `inspector.js` compiles itself and the modules it imports into `%LOCALAPPDATA%\baseline\debugger`, in a folder named for the versions of `baseline.js` and those modules, and makes a new one when one changes. A key then draws in about 10 ms, against a sixth of a second interpreted. Each start notes that its folder was used, and deletes the folders no window has used for a week (each about 200 KB), so another checkout's copy stays while it is in use.

### Your own debugger

`baseline.debug` is there for any host. `attach(controller, { pauseOnEntry })` takes an object whose `paused(event)` is called at each stop and answers `'into'`, `'over'`, `'out'`, or anything else to go on; an optional `poll()` is called every thousand statements, for a pause asked for meanwhile. The event has `reason` (`entry`, `breakpoint`, `debugger`, `step`, `exception`, `pause`), `exception`, `uncaught` (for an exception, whether nothing will catch it), `frames` (each `{ name, path, line, column }`), `scopes(index)`, `evaluate(index, code)` and `source(index)`. `pauseOnExceptions(mode)` sets which throws stop: `'uncaught'`, `'all'` (or `true`), or `'none'` (or `false`). `functionInfo(fn)` describes a function the interpreter made (`name`, `kind`, `async`, `generator`, `params`, `path`, `line`, `column`) and gives `null` for any other, a compiled or built-in one, so a program can also tell which way it runs; it needs no `attach`. Only code that starts after `attach` stops.

```js
baseline.debug.attach({
    paused(event) {
        const frame = event.frames[0];

        WScript.Echo(event.reason + " at " + frame.path + ":" + frame.line);

        return "into";
    }
}, { pauseOnEntry: true });

baseline.eval(source, { use: ["module"], path: "C:\\scripts\\job.js" });
baseline.debug.detach();
```

A controller that throws is detached, so the program runs on, and its error is kept in `baseline.debug.failure`.

## Files

| File | Holds |
|---|---|
| `debugger/program.esx.js` | `debugFile(path, folder, options)`: the program's side of a session |
| `debugger/channel.esx.js` | `createChannel(folder, side)`: the folder both sides talk through |
| `debugger/inspector.esx.js` | `Inspector({ send, width, height, colors })`: the window's state and screen, with `message()`, `key()` and `screen()` |
| `debugger/window.esx.js` | `runWindow(folder, options)`: the window's loop of keys, messages and drawing |
| `debugger/inspector.js` | the window's script: compiles the inspector once, then runs it |
| `debugger/keys.ps1` | reads the keys for the window |

## Limits

- **Interpreted code only:** a program runs slower under the debugger than compiled, and compiled code does not stop.
- **Generators and async functions** show in Call Stack by their names: a generator's body above the `next()` that resumed it, and an async function's code after an `await` with nothing below it, since a promise job resumed it. DevTools would show the awaiting callers beneath, as an async stack.
- **Uncaught exceptions** are judged as the program stands at the throw. Native code between two interpreted calls (a host's own error handling, a compiled function) counts as not catching. A handler added after the throw is not seen, and an async generator's awaits count as handled. A `try` around a `new Promise(…)` that is never awaited counts as catching its executor's throw.
- **No `.wsf` files,** and no editing the code while it runs: change the file and start again.

## Tests

`node tests/tools/debug-check.js` drives `baseline.debug` with scripted controllers under Node: where a program stops and why, stepping, breakpoints, `debugger;`, throws (every one, or only those nothing catches, through promises and awaits), a pause, the call stack (generator and async frames by name), scopes and evaluation. `node tests\debugger\run.js` checks the rest under cscript: the program's side, with Node playing the inspector through the session folder; each scenario of `tests/debugger/screens/`, keys and messages through the inspector, against the screens in `tests/debugger/expected/` (`--record` writes them, `--screens` runs only these); and both sides together as `xscript //debugger` runs them, with the keys `keys.ps1` would send written to the window's input, and a scratch cache with stale copies in it, to see which the window's start deletes.
