// console.esx.js
// The console namespace of the WHATWG Console Living Standard
// (https://console.spec.whatwg.org/, Last Updated 21 December 2026) for Windows
// Script Host. Section numbers and anchors below are that page's.
//
// A console prints through a sink, { write(logLevel, text), clear(), colors }, so
// where output goes is the host's choice: hostSink() writes to cscript's standard
// output and standard error, bufferSink() keeps messages in memory. Importing this
// module installs a console on the global object when the host has none.

import { inspect } from './inspect.esx.js';
import { ESC, RESET, paint, sgr, styleParameters, cssParameters, visibleLength } from './ansi.esx.js';

// LOOKS gives each log level that has one its look: a label printed on the line above
// the message, and the style of the message's own text. Values inside a message keep
// their own colors.
const LOOKS = {
    'warn':            { label: "WARNING", style: 'yellow' }
    , 'countReset':    { label: "WARNING", style: 'yellow' }
    , 'reportWarning': { label: "WARNING", style: 'yellow' }
    , 'error':         { label: "ERROR",   style: 'red' }
    , 'assert':        { label: "ERROR",   style: 'red' }
    , 'info':          { label: null,      style: 'blue' }
    , 'debug':         { label: null,      style: 'darkgray' }
};

// ERROR_LEVELS are the log levels hostSink() writes to standard error: the "warn" and
// "error" severities of §2.3.1, plus the warnings the console reports itself.
export const ERROR_LEVELS = ['error', 'assert', 'warn', 'countReset', 'reportWarning'];

// SPECIFIER matches a format specifier (§2.2.1), or "%%".
const SPECIFIER = /%[sdifoOc%]/g;

/*
 * Formatted
 * Text the console has already formatted (an inspected value, a group label, a table,
 * a stack trace), which the Printer prints as it is.
 */
class Formatted {
    constructor(text /*:string*/) {
        this.text = text;
    }
}

/*
 * attempt
 * Runs a read that may throw and returns its result, or the fallback when it throws.
 */
function attempt(read /*:function*/, fallback /*:any*/) /*:any*/ {
    try {
        return read();
    } catch(error) {
        return fallback;
    }
}

/*
 * padded
 * A whole number as text, with zeros in front up to width digits.
 */
function padded(value /*:number*/, width /*:number*/) /*:string*/ {
    return String(value).padStart(width, '0');
}

/*
 * duration
 * A span of milliseconds as the timing functions print it: "12.345ms" below a second,
 * "1.234s" below a minute, "1:02.345 (m:ss.mmm)" below an hour, then
 * "1:02:03.456 (h:mm:ss.mmm)". The rounding is done in whole numbers, since JScript's
 * toFixed rounds some halves the wrong way.
 */
export function duration(ms /*:number*/) /*:string*/ {
    const micros = Math.round(ms * 1000);

    // Compared after rounding, so 999.9996 ms prints as 1.000s, not 1000.000ms.
    if(micros < 1000000)
        return Math.floor(micros / 1000) + '.' + padded(micros % 1000, 3) + "ms";

    const whole   = Math.round(ms)
        , millis  = padded(whole % 1000, 3)
        , seconds = Math.floor(whole / 1000)
        , minutes = Math.floor(seconds / 60)
        , hours   = Math.floor(minutes / 60);

    if(seconds < 60)
        return seconds + '.' + millis + "s";

    if(minutes < 60)
        return minutes + ':' + padded(seconds % 60, 2) + '.' + millis + " (m:ss.mmm)";

    return hours + ':' + padded(minutes % 60, 2) + ':' + padded(seconds % 60, 2) + '.' + millis + " (h:mm:ss.mmm)";
}

/*
 * toStrings
 * Converts a value to a sequence<DOMString> as Web IDL does: it must be an iterable
 * object, and each item is converted with ToString.
 *
 * Throws: TypeError when the value is not an iterable object.
 */
function toStrings(value /*:any*/) /*:Array*/ {
    if(false
        || value === null
        || (typeof value !== 'object' && typeof value !== 'function')
        || typeof value[Symbol.iterator] !== 'function'
    )
        throw new TypeError("console.table: properties must be a sequence of strings.");

    return Array.from(value, (item) => `${item}`);
}

/*
 * buildTable
 * Lays out tabular data as a box-drawn table, or returns null when the data is not
 * tabular (§1.1.7). Each own enumerable property of the data is a row, keyed by
 * "(index)"; a row whose value is an object has a column per property, and a row
 * whose value is not has a "Values" column. A Map's entries are rows with "Key" and
 * "Values" columns and a Set's values are rows with a "Values" column, both keyed by
 * "(iteration index)". Given columns, only those properties are shown, in that order.
 *
 * Input:  data     — the tabular data
 *         columns  — the property names to show, or null for all of them
 *         describe — formats one cell's value
 * Output: the table, or null
 */
function buildTable(data /*:any*/, columns /*:?Array*/, describe /*:function*/) /*:?string*/ {
    if(data === null || (typeof data !== 'object' && typeof data !== 'function'))
        return null;

    const rows   = []
        , keys   = []
        , VALUES = "Values";

    let indexName   = "(index)"
        , hasValues = false
        , counter   = 0;

    if(data instanceof Map) {
        indexName = "(iteration index)";

        entries: for(const [key, value] of data)
            rows.push({ index: String(counter++), cells: new Map([["Key", describe(key)], [VALUES, describe(value)]]) });

        keys.push("Key");
        hasValues = rows.length > 0;
    } else if(data instanceof Set) {
        indexName = "(iteration index)";

        values: for(const value of data)
            rows.push({ index: String(counter++), cells: new Map([[VALUES, describe(value)]]) });

        hasValues = rows.length > 0;
    } else {
        rowing: for(const index of Object.keys(data)) {
            const value = data[index]
                , cells = new Map();

            rows.push({ index, cells });

            if(value === null || typeof value !== 'object') {
                cells.set(VALUES, describe(value));
                hasValues = true;

                continue rowing;
            }

            columning: for(const key of Object.keys(value)) {
                if(columns !== null && !columns.includes(key))
                    continue columning;

                if(!keys.includes(key))
                    keys.push(key);

                cells.set(key, describe(value[key]));
            } // :rowing | columning
        } // :rowing
    }

    const heads = [indexName]
        .concat(columns !== null && !(data instanceof Map) && !(data instanceof Set) ? columns : keys)
        .concat(hasValues ? [VALUES] : []);

    const grid   = [heads].concat(rows.map((row) => [row.index].concat(heads.slice(1).map((head) => row.cells.get(head) ?? ''))))
        , widths = heads.map((head, column) => Math.max(...grid.map((line) => visibleLength(line[column]))) + 2);

    // center pads a cell's text on both sides to the column's width; rule draws a
    // border line from its corner and junction characters; line draws one row.
    const center = (text, width) => {
        const space = width - visibleLength(text)
            , left  = Math.floor(space / 2);

        return ' '.repeat(left) + text + ' '.repeat(space - left);
    };

    const rule = (left, middle, right) => left + widths.map((width) => '─'.repeat(width)).join(middle) + right
        , line = (cells) => '│' + cells.map((cell, column) => center(cell, widths[column])).join('│') + '│';

    return [rule('┌', '┬', '┐'), line(heads), rule('├', '┼', '┤')]
        .concat(grid.slice(1).map(line))
        .concat([rule('└', '┴', '┘')])
        .join('\n');
}

/*
 * createConsole
 * Makes a console namespace object that prints through a sink.
 *
 * Input:  sink    — { write(logLevel, text), clear(), colors }: write prints one
 *                   message (lines separated by "\n", no final newline); clear, when
 *                   present, clears the screen; colors says whether to style output
 *         options — { indent: one group level's indentation (two spaces),
 *                     inspect: options every inspection starts from (inspect.esx.js) }.
 *                   The inspect object is kept, not copied, so its owner can change
 *                   it later (to show function descriptions in a developer mode).
 * Output: the console namespace object
 */
export function createConsole(sink /*:object*/, options /*:?object*/) /*:object*/ {
    const settings = Object.assign({ indent: '  ', inspect: {} }, options)
        , counts   = new Map()     // §1.2 the count map
        , timers   = new Map()     // §1.4 the timer table
        , groups   = [];           // §1.3 the group stack

    const clock = typeof globalThis.performance === 'object' && globalThis.performance !== null && typeof performance.now === 'function'
        ? () => performance.now()
        : () => Date.now();

    /*
     * inspectValue
     * Inspects a value with the console's inspection options, the sink's color setting
     * and any options a caller adds.
     */
    function inspectValue(value /*:any*/, extra /*:?object*/) /*:string*/ {
        return inspect(value, Object.assign({}, settings.inspect, { colors: sink.colors === true }, extra));
    }

    /*
     * toText
     * The %s conversion, String(value) (§2.2 step 6.1). For a value String() cannot
     * convert (a COM object, an object whose toString throws), the value is inspected
     * instead, so that logging never throws.
     */
    function toText(value /*:any*/) /*:string*/ {
        return attempt(() => String(value), null) ?? inspectValue(value);
    }

    /*
     * render
     * The parts of a message joined by spaces: strings as they are (in the given style),
     * formatted text as it is, every other value inspected.
     */
    function render(args /*:Array*/, style /*:string*/) /*:string*/ {
        return args.map((arg) => {
            return arg instanceof Formatted
                ? arg.text
                : typeof arg === 'string'
                    ? paint(arg, style)
                    : inspectValue(arg);
        }).join(' ');
    }

    // Console Standard §2.3 Printer(logLevel, args[, options]), which the standard leaves to the
    // implementation. A level with a look gets its label on the line above and its
    // style on the message's own text; inside a group every line is indented one more
    // level than its parent (§1.3).
    function printer(level /*:string*/, args /*:Array*/) /*:void*/ {
        const look   = LOOKS[level] ?? null
            , colors = sink.colors === true
            , style  = look !== null && colors ? styleParameters(look.style) : '';

        let text = render(args, style);

        if(look !== null && look.label !== null)
            text = (colors ? paint(look.label, styleParameters('italic ' + look.style)) : look.label) + '\n' + text;

        if(groups.length > 0) {
            const pad = settings.indent.repeat(groups.length);

            text = pad + text.split('\n').join('\n' + pad);
        }

        sink.write(level, text);
    }

    // Console Standard §2.2 Formatter(args). Two points the standard leaves open are settled the way
    // browsers and Node settle them: text a specifier substitutes is not scanned again,
    // so a logged string can never consume the arguments after it; and "%%" prints one
    // "%". A %c consumes its argument and styles the text after it, up to the next %c,
    // with the CSS a terminal can show (ansi.esx.js cssParameters).
    function formatter(args /*:Array*/) /*:Array*/ {
        const target = args[0];

        if(args.length === 1 || typeof target !== 'string')
            return args;

        let next     = 1
            , styled = false;

        const text = target.replace(SPECIFIER, function($0, $$, $_) {
            if($0 === '%%')
                return '%';

            if(next >= args.length)
                return $0;

            const current = args[next++];

            switch($0) {
                case '%s': {
                    return toText(current)
                }

                case '%d':
                case '%i': {
                    return typeof current === 'symbol'
                        ? 'NaN'
                        : String(attempt(() => parseInt(current, 10), NaN))
                }

                case '%f': {
                    return typeof current === 'symbol'
                        ? 'NaN'
                        : String(attempt(() => parseFloat(current), NaN))
                }

                case '%o': {
                    return inspectValue(current, { depth: 4 })
                }

                case '%O': {
                    return inspectValue(current)
                }

                default: {
                    const parameters = cssParameters(toText(current));

                    if(sink.colors !== true)
                        return '';

                    styled = true;

                    return RESET + (parameters === '' ? '' : sgr(parameters));
                }
            } // :switch $0
        });

        return [styled ? text + RESET : text].concat(args.slice(next));
    }

    // Console Standard §2.1 Logger(logLevel, args)
    function logger(level /*:string*/, args /*:Array*/) /*:void*/ {
        if(args.length === 0)
            return;

        printer(level, args.length === 1 ? args : formatter(args));
    }

    // Console Standard §2.4 Reporting warnings
    function reportWarning(description /*:string*/) /*:void*/ {
        printer('reportWarning', [description]);
    }

    /*
     * openGroup
     * §1.3.1 group / §1.3.2 groupCollapsed: prints the label, formatted from the data,
     * then opens a group one level deeper. A terminal has no collapsed groups, so both
     * open the same way; a group with no data prints no label.
     */
    function openGroup(level /*:string*/, data /*:Array*/) /*:void*/ {
        if(data.length > 0) {
            const label = render(formatter(data), '');

            printer(level, [new Formatted(sink.colors === true ? paint(label, styleParameters('bold')) : label)]);
        }

        groups.push({ level });
    }

    /*
     * stackText
     * The call stack above a console function, one frame per line. Engines without a
     * stack property on errors (JScript) give "(stack unavailable)".
     */
    function stackText(boundary /*:function*/) /*:string*/ {
        const holder = {};

        if(typeof Error.captureStackTrace === 'function')
            Error.captureStackTrace(holder, boundary);
        else
            holder.stack = attempt(() => new Error().stack, null);

        if(typeof holder.stack !== 'string' || holder.stack === '')
            return settings.indent + "(stack unavailable)";

        return holder.stack.split('\n').slice(1).map((frame) => settings.indent + frame.trim()).join('\n');
    }

    /*
     * labelOf
     * A counting or timing label as Web IDL converts an optional DOMString: undefined
     * gives "default", anything else ToString, which throws for a Symbol.
     */
    function labelOf(label /*:any*/) /*:string*/ {
        return label === void null ? 'default' : `${label}`;
    }

    const methods = {
        // Console Standard §1.1.1 assert(condition, ...data)
        assert(condition = false, ...data) {
            const MESSAGE = "Assertion failed";

            if(condition)
                return;

            if(data.length === 0)
                data.push(MESSAGE);
            else if(typeof data[0] !== 'string')
                data.unshift(MESSAGE);
            else
                data[0] = MESSAGE + ': ' + data[0];

            logger('assert', data);
        }

        // Console Standard §1.1.2 clear()
        , clear() {
            groups.length = 0;

            if(typeof sink.clear === 'function')
                sink.clear();
        }

        // Console Standard §1.1.3 debug(...data)
        , debug(...data) {
            logger('debug', data);
        }

        // Console Standard §1.1.4 error(...data)
        , error(...data) {
            logger('error', data);
        }

        // Console Standard §1.1.5 info(...data)
        , info(...data) {
            logger('info', data);
        }

        // Console Standard §1.1.6 log(...data)
        , log(...data) {
            logger('log', data);
        }

        // Console Standard §1.1.7 table(tabularData, properties)
        , table(...args) {
            const data    = args[0]
                , columns = args[1] === void null ? null : toStrings(args[1])
                , text    = buildTable(data, columns, (value) => inspectValue(value, { depth: 0 }));

            if(text === null)
                logger('log', [data]);
            else
                printer('log', [new Formatted(text)]);
        }

        // Console Standard §1.1.8 trace(...data)
        , trace(...data) {
            const label = data.length === 0 ? '' : render(formatter(data), '');

            printer('trace', [new Formatted("Trace" + (label === '' ? '' : ': ' + label) + '\n' + stackText(methods.trace))]);
        }

        // Console Standard §1.1.9 warn(...data)
        , warn(...data) {
            logger('warn', data);
        }

        // Console Standard §1.1.10 dir(item, options): options are inspection options (inspect.esx.js)
        , dir(...args) {
            const item    = args[0]
                , options = args[1];

            if(true
                && options != null
                && typeof options !== 'object'
                && typeof options !== 'function'
            )
                throw new TypeError("console.dir: options must be an object.");

            printer('dir', [new Formatted(inspectValue(item, Object.assign({ body: true }, options)))]);
        }

        // Console Standard §1.1.11 dirxml(...data): there is no DOM, so every item gets optimally useful formatting
        , dirxml(...data) {
            logger('dirxml', data.map((item) => new Formatted(inspectValue(item, { depth: 4 }))));
        }

        // Console Standard §1.2.1 count(label)
        , count(label = 'default') {
            const key   = labelOf(label)
                , total = (counts.get(key) ?? 0) + 1;

            counts.set(key, total);
            logger('count', [key + ': ' + total]);
        }

        // Console Standard §1.2.2 countReset(label)
        , countReset(label = 'default') {
            const key = labelOf(label);

            if(counts.has(key))
                counts.set(key, 0);
            else
                logger('countReset', ["Count for \"" + key + "\" does not exist"]);
        }

        // Console Standard §1.3.1 group(...data)
        , group(...data) {
            openGroup('group', data);
        }

        // Console Standard §1.3.2 groupCollapsed(...data)
        , groupCollapsed(...data) {
            openGroup('groupCollapsed', data);
        }

        // Console Standard §1.3.3 groupEnd(): popping an empty stack does nothing
        , groupEnd() {
            groups.pop();
        }

        // Console Standard §1.4.1 time(label)
        , time(label = 'default') {
            const key = labelOf(label);

            if(timers.has(key))
                reportWarning("Timer \"" + key + "\" already exists");
            else
                timers.set(key, clock());
        }

        // Console Standard §1.4.2 timeLog(label, ...data): the data is printed, not formatted
        , timeLog(label = 'default', ...data) {
            const key = labelOf(label);

            if(!timers.has(key)) {
                reportWarning("Timer \"" + key + "\" does not exist");

                return;
            }

            printer('timeLog', [key + ': ' + duration(clock() - timers.get(key))].concat(data));
        }

        // Console Standard §1.4.3 timeEnd(label)
        , timeEnd(label = 'default') {
            const key   = labelOf(label)
                , start = timers.get(key);

            if(!timers.has(key)) {
                reportWarning("Timer \"" + key + "\" does not exist");

                return;
            }

            timers.delete(key);
            printer('timeEnd', [key + ': ' + duration(clock() - start)]);
        }
    };

    // Console Standard §1 The console namespace: its [[Prototype]] is an empty object that inherits from
    // %Object.prototype%, not %Object.prototype% itself. Web IDL gives a namespace object
    // its identifier as its class string.
    const namespace = Object.create(Object.create(Object.prototype));

    Object.assign(namespace, methods);
    Object.defineProperty(namespace, Symbol.toStringTag, { value: 'console', configurable: true });

    return namespace;
}

/*
 * bufferSink
 * A sink that keeps the last messages in memory, up to limit (100 by default, the
 * order §2.3 suggests for a console that is not open). Its messages are
 * { level, text } records, oldest first.
 */
export function bufferSink(limit /*:?number*/ = 100) /*:object*/ {
    const messages = [];

    return {
        colors: false
        , messages
        , write(level, text) {
            messages.push({ level, text });

            if(messages.length > limit)
                messages.shift();
        }
        , clear() {
            messages.length = 0;
        }
    };
}

/*
 * colorsWanted
 * Whether the window shows SGR colors, as far as a script can tell: NO_COLOR set
 * turns them off and FORCE_COLOR set turns them on (the conventions of no-color.org
 * and of Node); otherwise they are on in Windows Terminal (WT_SESSION), ConEmu
 * (ConEmuANSI=ON), a terminal that names itself (TERM), or a console with the
 * registry's VirtualTerminalLevel set. A plain console without it would show the
 * escape sequences as text. Output redirected to a file cannot be told apart.
 */
function colorsWanted() /*:boolean*/ {
    return attempt(() => {
        const shell    = new ActiveXObject("WScript.Shell")
            , variable = (name) => {
                const value = shell.ExpandEnvironmentStrings('%' + name + '%');

                return value === '%' + name + '%' ? null : value;
            };

        if(variable('NO_COLOR') != null)
            return false;

        if(false
            || variable('FORCE_COLOR') != null
            || variable('WT_SESSION') != null
            || variable('ConEmuANSI') === 'ON'
            || variable('TERM') != null
        )
            return true;

        return attempt(() => shell.RegRead('HKCU\\Console\\VirtualTerminalLevel') == 1, false);
    }, false);
}

/*
 * asciiText
 * Text with each character outside ASCII as a \u{…} escape (an emoji is
 * "\u{1F600}"), which any stream takes.
 */
function asciiText(text /*:string*/) /*:string*/ {
    return text.replace(/[^\x00-\x7E]/gu, (character, $$, $_) => '\\u{' + character.codePointAt(0).toString(16).toUpperCase() + '}');
}

/*
 * hostSink
 * The sink for Windows Script Host: the levels in ERROR_LEVELS go to standard error,
 * the rest to standard output, styled when the window shows colors (colorsWanted).
 * Under wscript.exe, which has no standard streams, it is a bufferSink.
 */
export function hostSink() /*:object*/ {
    const streams = attempt(() => {
        const out = WScript.StdOut
            , err = WScript.StdErr;

        // Under wscript.exe the streams exist but any use of them throws.
        out.Write('');

        return { out, err };
    }, null);

    if(streams === null)
        return bufferSink();

    return {
        colors: colorsWanted()
        , write(level, text) {
            const stream = ERROR_LEVELS.includes(level) ? streams.err : streams.out;

            // Output redirected to a file takes only its code page's characters:
            // any other makes WriteLine throw "Invalid procedure call or argument".
            // Such a line is written again with escapes, rather than lost.
            try {
                stream.WriteLine(text);
            } catch(error) {
                stream.WriteLine(asciiText(text));
            }
        }
        , clear() {
            streams.out.Write(ESC + '[2J' + ESC + '[3J' + ESC + '[H');
        }
    };
}

// The console is installed only where the host has none, so Node and browsers keep
// their own. A host replacing an older console assigns createConsole(…) itself.
if(globalThis.console == null)
    globalThis.console = createConsole(hostSink());
