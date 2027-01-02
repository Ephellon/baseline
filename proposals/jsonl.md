# Proposal: JSONL

**Status:** built (2027-01-01). `docs/JSONL.md` describes it, and `tests/jsonl/` tests it. **Kind:** a library: a module shipped beside baseline in `jsonl/`, as the console is in `console/`. No new syntax.

## Summary

JSON Lines (<https://jsonlines.org>) keeps a list of records in a text file, one JSON value on each line:

```
{"when":"2026-12-24T10:00:00Z","what":"started"}
{"when":"2026-12-24T10:05:12Z","what":"error","message":"disk full"}
```

This proposal is a small library for such files: it reads them and writes them, and reads a file one line at a time, so a log of any size is never held in memory whole. The files are UTF-8, the usual encoding for text, with a line feed between lines.

## Motivation

JSON Lines is how logs, exports and data dumps are usually kept: each record is one line, so a file can be appended to without rewriting it, read as far as it is needed, and recovered past a damaged line. With `JSON` alone, a script splits and joins lines itself, and has to deal with what is easy to get wrong:

- carriage returns from files written on Windows;
- a byte order mark at the start, the invisible character some editors put first in a UTF-8 file;
- blank lines, especially the one after the last record;
- which line a parse error is on;
- reading a large file without loading it all;
- appending as UTF-8. The FileSystemObject, Windows's object for files, writes text in the ANSI code page (Windows's older encoding, one byte a character, for one alphabet), and ADODB.Stream, which can write UTF-8, can only rewrite a whole file, with a byte order mark.

## Examples

```javascript
import JSONL from './jsonl/jsonl.esx.js';

// A log a script adds to, one event at a time.
JSONL.append('C:\\logs\\events.jsonl', { when: new Date().toISOString(), what: 'started' });

// Reading it back: only one line is in memory at a time.
for(const event of JSONL.read('C:\\logs\\events.jsonl'))
    if(event.what === 'error')
        console.log(event.when, event.message);

// Text in and out.
const rows = JSONL.parse('{"id":1}\r\n{"id":2}\r\n');   // [{ id: 1 }, { id: 2 }]
JSONL.stringify(rows);                                  // '{"id":1}\n{"id":2}\n'
```

## Interface

```javascript
import JSONL from './jsonl/jsonl.esx.js';

JSONL.parse(text, reviver)            // → an array of values
JSONL.stringify(values, replacer)     // values: any iterable → text, one line each, ending in "\n"
JSONL.read(path, reviver)             // → a generator of the file's values, read a line at a time
JSONL.append(path, value, replacer)   // adds one line, making the file if it is missing
JSONL.write(path, values, replacer)   // writes a whole file
```

A `reviver` and a `replacer` are what `JSON.parse` and `JSON.stringify` take: optional functions that change each value as it is read or written. A generator hands out values one at a time, as a `for…of` loop asks for them.

The functions are also named exports (`import { read } from …`). Importing the module also installs a global `JSONL` where none exists, as importing the console installs `console`.

## Meaning

- **Reading** (`parse`, `read`): a leading byte order mark is skipped. A line's trailing `"\r"` is dropped. Blank lines, including whitespace-only ones, are skipped. Every other line must be one JSON value, parsed with `JSON.parse` and the reviver. An error is a `SyntaxError` that names the line: `line 3: …` for `parse`, and the path and line for `read`.
- **Writing** (`stringify`, `append`, `write`): each value is written with `JSON.stringify` and the replacer, followed by `"\n"`, never `"\r\n"`. A value with no JSON form (`undefined`, a function, a Symbol) is a `TypeError`, since a line must hold a value.
- **Files:** `write`, which rewrites the whole file anyway, writes UTF-8 with no byte order mark. `append` adds its line without reading the file, through a stream that writes the ANSI code page, so it writes every character outside ASCII as a `\u` escape, which JSON reads back as the same character. ASCII is the same bytes in UTF-8, so a file `write` made and `append` added to is still UTF-8 with no byte order mark.

## Vanilla equivalent

The whole module, which runs under baseline as it is. Tested 2026-12-24 with CRLF, blank lines, a byte order mark, an emoji and accented text, a parse error's line, the global, writing (checked byte by byte: UTF-8, no byte order mark, an empty file for no values), appending (escaped, no CR), reading it all back, and reading a file another tool wrote:

```javascript
// jsonl.esx.js
// JSON Lines (https://jsonlines.org): one JSON value per line, UTF-8, "\n" between.

// What a stream opened for appending in the ANSI code page writes unchanged:
// every character outside ASCII as a \u escape, which JSON reads back as it was.
const ascii = (json) => json.replace(/[\u007F-\uFFFF]/g, (character) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

function lineOf(value, replacer) {
    const json = JSON.stringify(value, replacer);

    if(json === undefined)
        throw new TypeError('A JSON Lines line must hold a JSON value, not ' + typeof value);

    return json;
}

function parseLine(line, where, reviver) {
    try {
        return JSON.parse(line, reviver);
    } catch(error) {
        throw new SyntaxError(where + ': ' + error.message);
    }
}

// The lines of a text, without a byte order mark, carriage returns or blank lines.
function* linesOf(text) {
    const lines = String(text).replace(/^\uFEFF/, '').split('\n');

    for(let index = 0; index < lines.length; ++index) {
        const line = lines[index].endsWith('\r') ? lines[index].slice(0, -1) : lines[index];

        if(line.trim() !== '')
            yield [index + 1, line];
    }
}

export function parse(text, reviver) {
    const values = [];

    for(const [number, line] of linesOf(text))
        values.push(parseLine(line, 'line ' + number, reviver));

    return values;
}

export function stringify(values, replacer) {
    let text = '';

    for(const value of values)
        text += lineOf(value, replacer) + '\n';

    return text;
}

// Reads a file line by line, so a large one is never held whole.
export function* read(path, reviver) {
    const stream = new ActiveXObject('ADODB.Stream');

    stream.Type = 2;               // text
    stream.Charset = 'utf-8';
    stream.LineSeparator = 10;     // adLF
    stream.Open();

    try {
        stream.LoadFromFile(path);

        for(let number = 1; !stream.EOS; ++number) {
            let line = stream.ReadText(-2);     // adReadLine

            if(number === 1)
                line = line.replace(/^\uFEFF/, '');

            if(line.endsWith('\r'))
                line = line.slice(0, -1);

            if(line.trim() === '')
                continue;

            const value = parseLine(line, path + ', line ' + number, reviver);

            yield value;
        }
    } finally {
        stream.Close();
    }
}

function open(path, mode) {
    return new ActiveXObject('Scripting.FileSystemObject').OpenTextFile(path, mode, true);
}

// Adds one value at the end of a file, made if it is missing, without reading it.
export function append(path, value, replacer) {
    const file = open(path, 8);    // ForAppending

    try {
        file.Write(ascii(lineOf(value, replacer)) + '\n');
    } finally {
        file.Close();
    }
}

// Writes a whole file of values, as UTF-8 with no byte order mark.
export function write(path, values, replacer) {
    const text  = new ActiveXObject('ADODB.Stream');
    const bytes = new ActiveXObject('ADODB.Stream');

    text.Type = 2;                 // text
    text.Charset = 'utf-8';
    bytes.Type = 1;                // binary
    text.Open();
    bytes.Open();

    try {
        text.WriteText(stringify(values, replacer));
        text.Position = Math.min(3, text.Size);    // past the byte order mark the stream begins with
        text.CopyTo(bytes);
        bytes.SaveToFile(path, 2);                 // adSaveCreateOverWrite
    } finally {
        bytes.Close();
        text.Close();
    }
}

const JSONL = { parse, stringify, read, append, write };

// Installed where the host has none, as the console is.
if(globalThis.JSONL == null)
    globalThis.JSONL = JSONL;

export default JSONL;
```

## Restrictions

- **UTF-8 files.** `read` reads UTF-8 (ASCII is a part of it). A file in another encoding must be converted first.
- **One value per line.** A value that spans lines (pretty-printed JSON) is a parse error on its first line. `stringify` never writes one, since JSON escapes a newline inside a string.
- **No comments.** A line that starts with `//` or `#` is not JSON, and is an error.
- **Windows Script Host for files.** `read`, `append` and `write` use `ADODB.Stream` and the FileSystemObject. `parse` and `stringify` run anywhere.

## Known issues

- **Breaking off a `read`.** A generator that is left without finishing keeps its file open until it is closed. A `for…of` that ends by `break`, `return` or a throw closes it, through the generator's `finally`. A generator advanced by hand, and then dropped, does not.
- **Appended lines are escaped.** A line `append` adds holds `\u00e9` where `write`, or another tool, would write `é`. Both are the same JSON, but a person reading the file sees the escapes, and a tool that compares the bytes sees a difference. So a file written and then appended to can hold both forms.
- **Two writers.** Two scripts appending to one file at the same moment can interleave their lines; nothing locks the file.
- **Blank lines are skipped, not refused.** That is what JSON Lines readers usually do, and it lets a file end in a newline. It also means a line of stray spaces, which another tool wrote by mistake, passes unnoticed. A record that is a string of spaces is written with its quotes (`"   "`), so it is never mistaken for one.
- **A global the spec does not define.** baseline's runtime installs only the globals the specification defines (`docs/CONTRACT.md` §8). `JSONL`, like `console`, is installed by its module when imported, and only where none exists, so a host's own `JSONL` wins. A script that runs without importing it, and expects the global, finds nothing.

## Decisions

Decided 2026-12-24.

- **Where it lives:** a `jsonl/` folder beside `console/`.
- **A global:** yes. Importing the module installs `JSONL` where none exists, as the console does.
- **UTF-8 instead of escapes:** yes for `write`, which rewrites the file anyway; `append` keeps the escapes, so it never reads the file.

## Open questions

None.

## History

- **2026-12-24:** drafted, with the vanilla module tested, and decided the same day.
- **2027-01-01:** built as planned, in ESX, as `jsonl/jsonl.esx.js`, with xscript loading it for a file that names `JSONL`. Building changed two details. A line that is not JSON is a `SyntaxError` with `JSON.parse`'s error as its `cause`, and an error of another kind that the reviver throws goes on as it is, where the vanilla made every error a `SyntaxError`. And `read`, whose ADODB.Stream loads the file's bytes into memory of its own, is described as keeping one line at a time in JavaScript, not as never holding the file.
