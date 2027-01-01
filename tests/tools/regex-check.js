// regex-check.js
// Compares baseline's regular expressions with Node's by running them: random
// patterns over the forms where JScript's own engine parts from the spec (the
// dot, under s too, \s and \S, classes and ranges, Annex B escapes, numbered and
// named groups and backreferences, lookaheads, quantifiers, case-insensitive
// letters) with random flags, each run on random strings. Node gives the expected
// matches; cscript runs the same cases through baseline's RegExp, natively where
// regexForJScript allows and on the matcher otherwise, and every match, capture,
// named group, lastIndex, `source` and `flags` must agree, and so must a replace
// with $<name> or $1 in its template. It also counts how many cases ran natively.
//
// Usage: node tests/tools/regex-check.js [cases] [seed]   (cases: 3000, seed: 1)

'use strict';

const childProcess = require('child_process');
const fs           = require('fs');
const os           = require('os');
const path         = require('path');

const CASES     = Number(process.argv[2] || 3000);
const SEED      = Number(process.argv[3] || 1);
const BACKSLASH = String.fromCharCode(92);
const BASELINE  = path.join(__dirname, '..', '..', 'baseline.js');

// Characters for patterns and strings, by code: ASCII letters among them i, I,
// k and s (whose case JScript folds its own way), digits, spaces, the line
// terminators, and the non-ASCII characters that fold to or from ASCII letters.
const SUBJECT_CODES = [0x61, 0x62, 0x69, 0x49, 0x6B, 0x73, 0x41, 0x42, 0x5F, 0x30, 0x31, 0x20, 0x09, 0x0A, 0x0D, 0x2E, 0x2D,
    0x130, 0x131, 0x17F, 0x212A, 0xE9, 0xC9, 0xA0, 0x2028, 0x2029, 0x3000, 0xFEFF];

let state = SEED >>> 0;

/*
 * random
 * A number in [0, 1) from a seeded generator (mulberry32), so a failing case can
 * be found again by its seed.
 */
function random() {
    state = (state + 0x6D2B79F5) >>> 0;

    let t = state;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const pick = (list) => list[Math.floor(random() * list.length)];
const escape = (code) => BACKSLASH + 'u' + code.toString(16).padStart(4, '0');

// The pieces of a pattern: B stands for a backslash, so no editing tool alters them.
const ATOMS = ['a', 'b', 'i', 'I', 'k', 's', 'A', '_', '0', ' ', '.', 'Bs', 'BS', 'Bd', 'BD', 'Bw', 'BW', 'B.', 'Bn', 'Br', 'Bt', 'Bx41',
    'BcJ', 'Bc1', 'Bc', 'B8', 'B01', '[^]', '[]', '-', '{', '}', ']', 'B/']
    .map((atom) => atom.split('B').join(BACKSLASH))
    .concat([escape(0x2028), escape(0xA0), escape(0x130), escape(0xE9)]);
const CLASS_ITEMS = ['a', 'b', 'i', 'I', 'k', 's', 'a-f', 'A-Z', 'h-j', '_', ' ', '-', '.', 'Bs', 'BS', 'Bd', 'Bw', 'BW', 'Bd-z', 'a-Bd', 'Bc1', 'B1', 'B]', 'B^']
    .map((item) => item.split('B').join(BACKSLASH))
    .concat([escape(0xA0), escape(0x2028), escape(0xE9) + '-' + escape(0xFF)]);
const QUANTIFIERS = ['', '', '', '*', '+', '?', '{2}', '{1,3}', '{0,}', '*?', '+?', '??'];
const FLAGS = ['', 'g', 'i', 'm', 'gi', 'im', 'gim', 'gm', 's', 'gs', 'is', 'ms', 'gims'];

/*
 * term / sequence / pattern
 * A random term (an atom, class, group, lookahead, assertion or backreference,
 * maybe quantified), a sequence of them, and alternatives of sequences.
 */
function term(depth, groups) {
    const roll = random();
    let atom;

    if(roll < 0.45) {
        atom = pick(ATOMS)
    } else if(roll < 0.62) {
        const items = [];

        counts: for(let count = 1 + Math.floor(random() * 3); count > 0; --count)
            items.push(pick(CLASS_ITEMS));

        atom = '[' + (random() < 0.3 ? '^' : '') + items.join('') + ']';
    } else if(roll < 0.74 && depth < 2) {
        const capturing = random() < 0.5
            , named     = capturing && random() < 0.4;
        let open = capturing ? '(' : '(?:';

        if(capturing)
            groups.count++;

        if(named) {
            groups.names.push('n' + groups.count);
            open = '(?<n' + groups.count + '>';
        }

        atom = open + pattern(depth + 1, groups) + ')';
    } else if(roll < 0.8 && depth < 2) {
        return '(?' + (random() < 0.5 ? '=' : '!') + pattern(depth + 1, groups) + ')'
    } else if(roll < 0.88) {
        return pick(['^', '$', BACKSLASH + 'b', BACKSLASH + 'B'])
    } else if(roll < 0.94 && groups.count > 0) {
        atom = groups.names.length > 0 && random() < 0.4 ? BACKSLASH + 'k<' + pick(groups.names) + '>' : BACKSLASH + (1 + Math.floor(random() * groups.count))
    } else {
        atom = pick(ATOMS)
    }

    return atom + pick(QUANTIFIERS);
}

function sequence(depth, groups) {
    let out = '';

    counts: for(let count = 1 + Math.floor(random() * 3); count > 0; --count)
        out += term(depth, groups);

    return out;
}

function pattern(depth, groups) {
    let out = sequence(depth, groups);

    while(random() < 0.2)
        out += '|' + sequence(depth, groups);

    return out;
}

function subject() {
    let out = '';

    lengths: for(let length = Math.floor(random() * 9); length > 0; --length)
        out += String.fromCharCode(pick(SUBJECT_CODES));

    return out;
}

/*
 * run
 * What a pattern gives in this engine: its source and flags, then for each
 * string up to three execs (one without g), each as [index, ...captures,
 * lastIndex, groups] or null, where groups is each name's capture, or 0 for a
 * match without them; then a replace on the string. The WSH side below does
 * the same, in ES3.
 */
function run(source, flags, subjects, names) {
    const template = names.length ? '<$<' + names[0] + '>|$1>' : '<$&>';
    let regex;

    try {
        regex = new RegExp(source, flags);
    } catch(error) {
        return error.name;
    }

    const out = [regex.source, regex.flags];

    texts: for(const text of subjects) {
        const execs = [];

        regex.lastIndex = 0;

        rounds: for(let round = flags.includes('g') ? 3 : 1; round > 0; --round) {
            const match = regex.exec(text);

            execs.push(match == null ? null : [match.index].concat(Array.from(match), [regex.lastIndex, match.groups === undefined ? 0 : names.map((name) => match.groups[name])]));

            if(match == null)
                break rounds;
        }

        regex.lastIndex = 0;
        execs.push(text.replace(regex, template));
        out.push(execs);
    }

    return out;
}

// Text as ASCII: each code unit outside printable ASCII as a backslash-u escape.
const asciiOnly = (text) => text.replace(new RegExp('[^' + String.fromCharCode(0x20) + '-' + String.fromCharCode(0x7E) + ']', 'g'), (char) => escape(char.charCodeAt(0)));

const cases = [];

counting: for(let index = 0; index < CASES; ++index) {
    const groups   = { count: 0, names: [] }
        , source   = pattern(0, groups)
        , flags    = pick(FLAGS)
        , subjects = [subject(), subject(), subject(), subject()];

    cases.push([source, flags, subjects, asciiOnly(JSON.stringify(run(source, flags, subjects, groups.names))), groups.names]);
}

// The WSH side: loads baseline.js, then the cases, and runs each as run() does.
const RUNNER = [
    'var files = new ActiveXObject("Scripting.FileSystemObject");',
    'function read(path) { var file = files.OpenTextFile(path, 1, false, 0), text = file.ReadAll(); file.Close(); return text; }',
    '// JScript own toString tells its RegExps from the matcher ones, which baseline reports as RegExps too.',
    'var classOf = Object.prototype.toString;',
    'eval(read(WScript.Arguments.Item(0)));',
    'eval(read(WScript.Arguments.Item(1)));',
    'var BACKSLASH = String.fromCharCode(92), failures = 0, natives = 0;',
    'function hex(code) { var text = code.toString(16); while(text.length < 4) text = "0" + text; return BACKSLASH + "u" + text; }',
    'function asciiOnly(text) { var out = ""; for(var i = 0; i < text.length; i++) { var code = text.charCodeAt(i); out += code < 32 || code > 126 ? hex(code) : text.charAt(i); } return out; }',
    'function run(source, flags, subjects, names) {',
    '    var regex, template = names.length ? "<$<" + names[0] + ">|$1>" : "<$&>";',
    '    try { regex = new RegExp(source, flags); } catch(error) { return error.name; }',
    '    if(classOf.call(regex) === "[object RegExp]") ++natives;',
    '    var out = [baseline.get(regex, "source"), baseline.get(regex, "flags")];',
    '    for(var s = 0; s < subjects.length; s++) {',
    '        var execs = [];',
    '        regex.lastIndex = 0;',
    '        for(var round = flags.indexOf("g") >= 0 ? 3 : 1; round > 0; --round) {',
    '            var match = regex.exec(subjects[s]), row = null, named = 0;',
    '            if(match != null) {',
    '                row = [match.index]; for(var m = 0; m < match.length; m++) row.push(match[m]); row.push(regex.lastIndex);',
    '                if(match.groups !== undefined) { named = []; for(var n = 0; n < names.length; n++) named.push(match.groups[names[n]]); }',
    '                row.push(named);',
    '            }',
    '            execs.push(row);',
    '            if(match == null) break;',
    '        }',
    '        regex.lastIndex = 0;',
    '        execs.push(subjects[s].replace(regex, template));',
    '        out.push(execs);',
    '    }',
    '    return out;',
    '}',
    'for(var c = 0; c < CASES.length; c++) {',
    '    var item = CASES[c], got = asciiOnly(JSON.stringify(run(item[0], item[1], item[2], item[4])));',
    '    if(got !== item[3] && ++failures <= 20) WScript.Echo("FAIL /" + asciiOnly(item[0]) + "/" + item[1] + " on " + asciiOnly(JSON.stringify(item[2])) + "\\n  node:     " + item[3] + "\\n  baseline: " + got);',
    '}',
    'WScript.Echo(CASES.length + " cases, " + natives + " native: " + (failures ? failures + " failure(s)" : "all agree"));',
    'WScript.Quit(failures ? 1 : 0);'
].join('\r\n');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'regex-check-'));
const runner = path.join(folder, 'runner.js');
const data   = path.join(folder, 'cases.js');

fs.writeFileSync(runner, RUNNER);
fs.writeFileSync(data, 'var CASES = [\r\n' + cases.map((item) => asciiOnly(JSON.stringify(item))).join(',\r\n') + '\r\n];\r\n');

let output = '', status = 0;

try {
    output = childProcess.execFileSync('cscript', ['//nologo', runner, BASELINE, data], { encoding: 'utf8', maxBuffer: 1 << 26 });
} catch(error) {
    output = String(error.stdout || '') + String(error.stderr || '');
    status = error.status || 1;
}

process.stdout.write(output);
fs.rmSync(folder, { recursive: true, force: true });
process.exitCode = status;
