// case-check.js
// Checks the i flag's case-insensitive matching against Node's on every code
// point that has a case: each one against the members of its class, its own
// upper and lower case, and its neighbors, with and without u (without it,
// code units only). Each pair runs four ways, since each reaches the matcher's
// case tables by its own path: a literal (/^p$/), a class (/^[p]$/), a wide
// range holding p but not the other (tried through the other's class), and a
// backreference (/^(.)\1$/ on the two). Node gives the expected answers;
// cscript runs the same through baseline's RegExp, whose matcher reads the
// tables tests/tools/unicode-tables.js writes into baseline.js.
//
// Usage: node tests/tools/case-check.js   (about a minute)

'use strict';

const fs           = require('fs');
const os           = require('os');
const path         = require('path');
const childProcess = require('child_process');

const BASELINE = path.join(__dirname, '..', '..', 'baseline.js');
const WIDE     = 0x4001;

// A code point in a pattern: \uXXXX, or \u{X} for one outside the BMP.
const unit = (cp) => cp > 0xFFFF ? '\\u{' + cp.toString(16) + '}' : '\\u' + cp.toString(16).padStart(4, '0');
const char = (cp) => String.fromCodePoint(cp);
const surrogate = (cp) => cp >= 0xD800 && cp <= 0xDFFF;

const cased = [];

cased: for(let cp = 0; cp < 0x110000; cp++) {
    if(surrogate(cp))
        continue cased;

    if(char(cp).toLowerCase() !== char(cp) || char(cp).toUpperCase() !== char(cp))
        cased.push(cp);
}

const everyCased = cased.map((cp) => char(cp)).join('');

/*
 * partners
 * The code points one is tried against: its class under /iu, its upper and
 * lower case where each is one code point, and the two beside it.
 */
function partners(cp, top) {
    const found = new Set(), finder = new RegExp(unit(cp), 'giu');
    let match;

    while((match = finder.exec(everyCased)))
        found.add(match[0].codePointAt(0));

    cases: for(const text of [char(cp).toUpperCase(), char(cp).toLowerCase()])
        if([...text].length === 1)
            found.add(text.codePointAt(0));

    found.add(cp - 1);
    found.add(cp + 1);
    found.delete(cp);

    return [...found].filter((other) => other >= 0 && other <= top && !surrogate(other));
}

/*
 * wide
 * A range of more than 0x4000 code points that holds `cp` and not `other`, or
 * null where the plane's edge leaves no room for one.
 */
function wide(cp, other, top) {
    const from = other < cp ? cp : cp - WIDE, to = other < cp ? cp + WIDE : cp;

    return from < 0 || to > top ? null : '[' + unit(from) + '-' + unit(to) + ']';
}

// Each group: [source, flags, subjects, expected as a string of 0s and 1s].
const groups = [];

modes: for(const [flags, top] of [['i', 0xFFFF], ['iu', 0x10FFFF]]) {
    const backrefs = [];

    points: for(const cp of cased) {
        if(cp > top)
            continue points;

        const others = partners(cp, top);

        if(!others.length)
            continue points;

        sources: for(const source of ['^' + unit(cp) + '$', '^[' + unit(cp) + ']$'])
            groups.push([source, flags, others.map(char), others.map((other) => new RegExp(source, flags).test(char(other)) ? 1 : 0).join('')]);

        ranges: for(const other of others) {
            const range = wide(cp, other, top);

            if(range != null)
                groups.push(['^' + range + '$', flags, [char(other)], new RegExp('^' + range + '$', flags).test(char(other)) ? '1' : '0']);
        }

        pairs: for(const other of others)
            backrefs.push(char(cp) + char(other));
    }

    const backref = '^(' + (flags.includes('u') ? '.' : '[\\s\\S]') + ')\\1$';

    groups.push([backref, flags, backrefs, backrefs.map((text) => new RegExp(backref, flags).test(text) ? 1 : 0).join('')]);
}

const tests = groups.reduce((sum, group) => sum + group[2].length, 0);

// Text as ASCII: each code unit outside printable ASCII as a \u escape.
const asciiOnly = (text) => text.replace(/[^\x20-\x7E]/g, (character, $$, $_) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

// The WSH side: loads baseline.js, then the groups, and runs each test.
const RUNNER = [
    'var files = new ActiveXObject("Scripting.FileSystemObject");',
    'function read(path) { var file = files.OpenTextFile(path, 1, false, 0), text = file.ReadAll(); file.Close(); return text; }',
    'eval(read(WScript.Arguments.Item(0)));',
    'eval(read(WScript.Arguments.Item(1)));',
    'var BACKSLASH = String.fromCharCode(92), failures = 0, tests = 0;',
    'function hex(code) { var text = code.toString(16); while(text.length < 4) text = "0" + text; return BACKSLASH + "u" + text; }',
    'function asciiOnly(text) { var out = ""; for(var i = 0; i < text.length; i++) { var code = text.charCodeAt(i); out += code < 32 || code > 126 ? hex(code) : text.charAt(i); } return out; }',
    'for(var g = 0; g < GROUPS.length; g++) {',
    '    var group = GROUPS[g], regex = new RegExp(group[0], group[1]);',
    '    for(var s = 0; s < group[2].length; s++) {',
    '        var got = regex.test(group[2][s]) ? "1" : "0";',
    '        ++tests;',
    '        if(got !== group[3].charAt(s) && ++failures <= 20) WScript.Echo("FAIL /" + group[0] + "/" + group[1] + " on " + asciiOnly(group[2][s]) + ": node " + group[3].charAt(s) + ", baseline " + got);',
    '    }',
    '}',
    'WScript.Echo(GROUPS.length + " patterns, " + tests + " tests: " + (failures ? failures + " failure(s)" : "all agree"));',
    'WScript.Quit(failures ? 1 : 0);'
].join('\r\n');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'case-check-'));
const runner = path.join(folder, 'runner.js');
const data   = path.join(folder, 'groups.js');

fs.writeFileSync(runner, RUNNER);
fs.writeFileSync(data, 'var GROUPS = [\r\n' + groups.map((group) => asciiOnly(JSON.stringify(group))).join(',\r\n') + '\r\n];\r\n');
console.log(groups.length + ' patterns, ' + tests + ' tests, over ' + cased.length + ' code points with a case');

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
