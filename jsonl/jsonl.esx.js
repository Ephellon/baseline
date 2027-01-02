// jsonl.esx.js
// JSON Lines (https://jsonlines.org): a list of records kept as text, one JSON value
// on each line, in UTF-8, with a line feed after each. parse and stringify work on
// text anywhere; read, append and write work on files, through Windows Script Host's
// ADODB.Stream and FileSystemObject. read hands out a file's values one line at a
// time, so a log of any size is never held in memory whole. Importing this module
// installs JSONL on the global object when the host has none, as importing the
// console installs console.
//
// Reading skips a byte order mark at the start, a carriage return at the end of a
// line, and lines that are blank or only spaces; a line that is not one JSON value is
// a SyntaxError that names the line. Writing puts each value on a line of its own,
// with "\n" after it, never "\r\n".

// U+FEFF, the byte order mark some editors put first in a UTF-8 file.
const BOM = 0xFEFF;

// ADODB.Stream's constants: its text and binary types, adLF for a line feed between
// lines, adReadLine to read one, and adSaveCreateOverWrite.
const TEXT_STREAM   = 2
    , BINARY_STREAM = 1
    , LINE_FEED     = 10
    , READ_LINE     = -2
    , OVERWRITE     = 2;

// The FileSystemObject's mode for adding to the end of a file.
const FOR_APPENDING = 8;

/**
 * JSON text as a stream in the ANSI code page writes it unchanged: each character
 * outside ASCII as a \u escape, which JSON reads back as the same character.
 *
 * @param {string} json
 * @returns {string}
 */
const asciiOnly = (json) => json.replace(/[^\x00-\x7F]/g, (character, $$, $_) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

/**
 * One value's line, without its line feed: its JSON, or a TypeError for a value that
 * has none (undefined, a function, a Symbol), since a line must hold a value.
 *
 * @param {*} value
 * @param {?(function|Array)} replacer - as JSON.stringify takes one
 * @returns {string}
 */
function lineOf(value /*:any*/, replacer /*:any*/) /*:string*/ {
    const json = JSON.stringify(value, replacer);

    if(json === void null)
        throw new TypeError("A JSON Lines line must hold a JSON value, not " + typeof value);

    return json;
}

/**
 * One line's value, parsed with the reviver. A line that is not JSON is a SyntaxError
 * that says where it is, with JSON.parse's error as its cause; JSON.parse finds that
 * before the reviver runs, and an error of another kind the reviver throws goes on as
 * it is.
 *
 * @param {string} line
 * @param {string} where    - "line 3", or a file's path and line
 * @param {?function} reviver
 * @returns {*}
 */
function parseLine(line /*:string*/, where /*:string*/, reviver /*:any*/) /*:any*/ {
    try {
        return JSON.parse(line, reviver);
    } catch(error) {
        if(!(error instanceof SyntaxError))
            throw error;

        throw new SyntaxError(where + ': ' + error.message, { cause: error });
    }
}

/**
 * A line as read, ready to parse: its carriage return gone, or null for a blank one.
 *
 * @param {string} line
 * @returns {?string}
 */
function trimmed(line /*:string*/) /*:?string*/ {
    const text = line.endsWith('\r') ? line.slice(0, -1) : line;

    return text.trim() === '' ? null : text;
}

/**
 * The values of JSON Lines text.
 *
 * @param {string} text
 * @param {?function} reviver - as JSON.parse takes one
 * @returns {Array}
 */
export function parse(text /*:any*/, reviver /*:any*/ = void null) /*:Array*/ {
    const lines  = String(text).split('\n')
        , values = [];

    if(lines[0].charCodeAt(0) === BOM)
        lines[0] = lines[0].slice(1);

    lines: for(let index = 0; index < lines.length; ++index) {
        const line = trimmed(lines[index]);

        if(line !== null)
            values.push(parseLine(line, 'line ' + (index + 1), reviver));
    } // :lines

    return values;
}

/**
 * Values as JSON Lines text: one line each, each ending in "\n".
 *
 * @param {*} values                   - any iterable
 * @param {?(function|Array)} replacer - as JSON.stringify takes one
 * @returns {string}
 */
export function stringify(values /*:any*/, replacer /*:any*/ = void null) /*:string*/ {
    const lines = [];

    values: for(const value of values)
        lines.push(lineOf(value, replacer) + '\n');

    return lines.join('');
}

/**
 * A file's values, read one line at a time, so a large file is never held whole. A
 * loop that ends early (break, return, a throw) closes the file, through the
 * generator's finally.
 *
 * @param {string} path
 * @param {?function} reviver - as JSON.parse takes one
 * @returns {Generator}
 */
export function* read(path /*:string*/, reviver /*:any*/ = void null) /*:Generator*/ {
    const stream = new ActiveXObject("ADODB.Stream");

    stream.Type          = TEXT_STREAM;
    stream.Charset       = 'utf-8';
    stream.LineSeparator = LINE_FEED;
    stream.Open();

    try {
        stream.LoadFromFile(path);

        lines: for(let number = 1; !stream.EOS; ++number) {
            let text = stream.ReadText(READ_LINE);

            if(number === 1 && text.charCodeAt(0) === BOM)
                text = text.slice(1);

            const line = trimmed(text);

            if(line !== null)
                yield parseLine(line, path + ', line ' + number, reviver);
        } // :lines
    } finally {
        stream.Close();
    }
}

/**
 * Adds one value at the end of a file, making the file if it is missing, without
 * reading it. The stream writes the ANSI code page, so characters outside ASCII go in
 * as \u escapes, and the file stays UTF-8.
 *
 * @param {string} path
 * @param {*} value
 * @param {?(function|Array)} replacer - as JSON.stringify takes one
 */
export function append(path /*:string*/, value /*:any*/, replacer /*:any*/ = void null) /*:void*/ {
    const line = asciiOnly(lineOf(value, replacer)) + '\n'
        , file = new ActiveXObject("Scripting.FileSystemObject").OpenTextFile(path, FOR_APPENDING, true);

    try {
        file.Write(line);
    } finally {
        file.Close();
    }
}

/**
 * Writes a whole file of values, as UTF-8 with no byte order mark: an empty file for
 * no values.
 *
 * @param {string} path
 * @param {*} values                   - any iterable
 * @param {?(function|Array)} replacer - as JSON.stringify takes one
 */
export function write(path /*:string*/, values /*:any*/, replacer /*:any*/ = void null) /*:void*/ {
    const content = stringify(values, replacer)
        , text    = new ActiveXObject("ADODB.Stream")
        , bytes   = new ActiveXObject("ADODB.Stream");

    text.Type    = TEXT_STREAM;
    text.Charset = 'utf-8';
    bytes.Type   = BINARY_STREAM;
    text.Open();
    bytes.Open();

    try {
        text.WriteText(content);

        // Past the byte order mark a UTF-8 text stream begins with.
        text.Position = Math.min(3, text.Size);
        text.CopyTo(bytes);
        bytes.SaveToFile(path, OVERWRITE);
    } finally {
        bytes.Close();
        text.Close();
    }
}

const JSONL = { parse, stringify, read, append, write };

export default JSONL;

// Installed where the host has none of its own, as the console is.
if(globalThis.JSONL === void null || globalThis.JSONL === null)
    Object.defineProperty(globalThis, 'JSONL', { value: JSONL, writable: true, enumerable: false, configurable: true });
