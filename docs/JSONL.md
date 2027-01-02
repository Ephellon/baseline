# jsonl

Windows Script Host has no way to read or write JSON Lines, the format logs, exports and data dumps are often kept in: one JSON value on each line of a text file. The `jsonl/` folder has one, written in ESX and run through baseline, following <https://jsonlines.org>: UTF-8 text, one value a line, a line feed after each.

```
{"when":"2026-12-24T10:00:00Z","what":"started"}
{"when":"2026-12-24T10:05:12Z","what":"error","message":"disk full"}
```

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that names `JSONL` gets it, as it gets the console.
- **Faster start:** compile the folder once with `xscript //C jsonl`, and again after updating `baseline.js`. xscript then uses `jsonl\dist`.
- **From your own module:** `import JSONL from "./jsonl/jsonl.esx.js";` (the path relative to your file), or the functions by name: `import { read, append } from …`. Importing it also installs `JSONL` on the global object when there is none.

```js
// A log a script adds to, one event at a time.
JSONL.append("C:\\logs\\events.jsonl", { when: new Date().toISOString(), what: "started" });

// Reading it back, one line at a time.
for(const event of JSONL.read("C:\\logs\\events.jsonl"))
    if(event.what === "error")
        console.log(event.when, event.message);

// Text in and out.
const rows = JSONL.parse('{"id":1}\r\n{"id":2}\r\n');   // [{ id: 1 }, { id: 2 }]
JSONL.stringify(rows);                                  // '{"id":1}\n{"id":2}\n'
```

## The functions

| Function | What it does |
|---|---|
| `JSONL.parse(text, reviver)` | the values of JSON Lines text, as an array |
| `JSONL.stringify(values, replacer)` | any iterable of values as text: one line each, each ending in `"\n"` |
| `JSONL.read(path, reviver)` | a file's values, read one line at a time, as a generator |
| `JSONL.append(path, value, replacer)` | adds one line at the end of a file, making the file if it is missing |
| `JSONL.write(path, values, replacer)` | writes a whole file of values |

A `reviver` and a `replacer` are what `JSON.parse` and `JSON.stringify` take: optional functions that change each value as it is read or written. A generator hands out values one at a time, as a `for…of` loop asks for them.

- **Reading** (`parse`, `read`): a byte order mark at the start, the invisible character some editors put first in a UTF-8 file, is skipped; so is a carriage return at the end of a line, and a line that is blank or only spaces. Every other line must be one JSON value. One that isn't is a `SyntaxError` that says where it is, `line 3: …` for `parse`, and the file's path and line for `read`, with `JSON.parse`'s own error as its `cause`. A value that spans lines, pretty-printed JSON, fails on its first line, and so does a comment (`//` or `#`). An error of another kind that the reviver throws goes on as it is.
- **Writing** (`stringify`, `append`, `write`): each value is written with `JSON.stringify` and the replacer, then `"\n"`, never `"\r\n"`. A value that has no JSON form, `undefined`, a function or a Symbol, or one the replacer turns into `undefined`, is a `TypeError`, since a line must hold a value. A line feed inside a string is written as `\n`, so no value ever takes two lines.
- **`write`** writes UTF-8 with no byte order mark, and an empty file for no values. **`append`** adds its line without reading the file, through the FileSystemObject, which writes the ANSI code page, Windows' older one-byte encoding. So it writes each character outside ASCII as a `\u` escape, which JSON reads back as the same character, and the file stays UTF-8 with no byte order mark.
- **`read`** closes the file when its loop ends, early or not: a `for…of` that stops with `break`, `return` or a throw closes it through the generator's `finally`. A file that can't be opened is ADODB.Stream's own error, `File could not be opened.`

## Known issues

- **One line at a time, in JavaScript.** `read` turns one line at a time into a string and a value, so a large log is never one string, or one array. ADODB.Stream, which reads the file as UTF-8, still loads the file's bytes into memory of its own.
- **A generator advanced by hand.** One that is dropped before it finishes, rather than left by a `for…of`, keeps its file open until the run ends.
- **Appended lines are escaped.** A line `append` adds holds `\u00e9` where `write`, or another tool, writes `é`. Both are the same JSON, but a person reading the file sees the escapes, and a tool that compares bytes sees a difference.
- **Two writers.** Two scripts appending to one file at the same moment can interleave their lines; nothing locks the file.
- **Blank lines are skipped, not refused,** as JSON Lines readers usually do, which lets a file end in a line feed. A line of stray spaces that another tool wrote passes unnoticed. A value that is a string of spaces is written with its quotes (`"   "`), so it is never taken for one.
- **UTF-8 files.** `read` reads UTF-8, which includes ASCII. A file in another encoding must be converted first.
- **Windows Script Host for files.** `read`, `append` and `write` use ADODB.Stream and the FileSystemObject; `parse` and `stringify` work anywhere.
- **A global the specification doesn't define.** baseline's runtime installs only the globals the specification defines (`docs/CONTRACT.md` §8). `JSONL`, as `console` is, is installed by its module, and only where there is none, so a host's own wins.

## Tests

`node tests\jsonl\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/jsonl/fixtures/` under Node and under `xscript`, and compares the output with `expected/NAME.txt` (`tests/README.md`). Node has no `JSONL`, so it loads the folder's own module first and runs it natively: the reference for baseline compiling and interpreting it. `text.esx.js` checks `parse` and `stringify`: line endings, a byte order mark, blank lines, text outside ASCII, revivers and replacers, the errors, and the module's exports beside its global. `files.esx.js`, under xscript only, writes, appends and reads files in a folder of its own under `%TEMP%`, and checks their bytes: UTF-8 with no byte order mark, `\n` and never `\r\n`, the escapes `append` writes, a file another tool wrote with a byte order mark and `\r\n`, and a bad line's path and number. `--compiled` compiles the folder first, so xscript uses `jsonl\dist`; `tests/all.js` runs the suite both ways.
