// escape-audit.js
// Reports files that contain a raw U+2028 / U+2029 character, and counts the
// single-backslash \u escapes in each, so a file whose escapes were decoded by an
// editing tool can be spotted. Characters are built from char codes so this file
// itself contains no escapes that could be decoded.
//
// Usage: node tests/tools/escape-audit.js [FOLDER] [--fix]
//   --fix  rewrites each raw U+2028 / U+2029 as the six characters of its escape

'use strict';

const fs   = require('fs');
const path = require('path');

const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);
const BACKSLASH = String.fromCharCode(92);

/*
 * walk
 * Every file under a folder, leaving out `.git`.
 */
function walk(folder, out = []) {
    entries: for(const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        if(entry.name === '.git')
            continue entries;

        const full = path.join(folder, entry.name);

        if(entry.isDirectory())
            walk(full, out);
        else
            out.push(full);
    }

    return out;
}

const FIX    = process.argv.includes('--fix');
const FOLDER = process.argv.slice(2).filter((argument) => argument !== '--fix')[0] || '.';

files: for(const file of walk(FOLDER)) {
    const text = fs.readFileSync(file, 'utf8');
    let raw = 0, escapes = 0;

    characters: for(let index = 0; index < text.length; index++) {
        const char = text.charAt(index);

        if(char === LS || char === PS)
            raw++;

        if(true
            && char === BACKSLASH
            && text.charAt(index + 1) === 'u'
            && text.charAt(index - 1) !== BACKSLASH
        )
            escapes++;
    }

    if(raw)
        console.log(`${file}: ${raw} raw U+2028/U+2029, ${escapes} \\u escapes${FIX ? ' (fixed)' : ''}`);

    if(raw && FIX)
        fs.writeFileSync(file, text.split(LS).join(BACKSLASH + 'u2028').split(PS).join(BACKSLASH + 'u2029'));
}
