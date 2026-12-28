// roundtrip-check.js
// For ES3 sources: parse, print, and parse the printed text again. The two trees
// must be equal (ignoring positions, raw text, comments and parentheses), and each
// statement should start on the line it came from. This checks the printer and
// the parser against each other.
//
// Usage: node tests/tools/roundtrip-check.js FILE...

'use strict';

const fs   = require('fs');
const load = require('./load');

const { baseline }            = load();
const { parse, printProgram } = baseline.internals;

const IGNORED = new Set(['start', 'end', 'line', 'column', 'raw', 'comments', 'parenthesized', 'parenStart', 'features', 'flags', 'info', 'form', 'octal', 'directive', 'quote']);

/*
 * shape
 * A comparable copy of a tree without positions and formatting fields.
 */
function shape(node) {
    if(Array.isArray(node))
        return node.map(shape);

    if(node == null || typeof node !== 'object')
        return node;

    const out = {};

    keys: for(const key of Object.keys(node).sort())
        if(!IGNORED.has(key))
            out[key] = shape(node[key]);

    return out;
}

/*
 * firstDifference
 * The path to the first place two shapes differ.
 */
function firstDifference(a, b, path) {
    if(typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b))
        return path + ` (${JSON.stringify(a)} vs ${JSON.stringify(b)})`.slice(0, 300);

    if(a == null || typeof a !== 'object')
        return a === b || (a !== a && b !== b) ? null : path + ` (${JSON.stringify(a)} vs ${JSON.stringify(b)})`;

    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

    keys: for(const key of keys) {
        const found = firstDifference(a[key], b[key], path + '.' + key);

        if(found)
            return found;
    }

    return null;
}

let failed = 0;

files: for(const file of process.argv.slice(2)) {
    const source = fs.readFileSync(file, 'utf8');
    let printed, first, second;

    try {
        first   = parse(source, {});
        printed = printProgram(first, source);
        second  = parse(printed, {});
    } catch(error) {
        failed++;
        console.log(`FAIL  ${file}: ${error.message}`);

        if(printed)
            fs.writeFileSync(file.replace(/[\\/]/g, '_') + '.printed.js', printed);

        continue files;
    }

    const difference = firstDifference(shape(first.body), shape(second.body), 'body');
    let   moved = 0;

    characters: for(let index = 0; index < first.body.length; index++)
        if(first.body[index].line !== second.body[index].line)
            moved++;

    if(difference) {
        failed++;
        console.log(`FAIL  ${file}: trees differ at ${difference}`);
    } else {
        console.log(`ok    ${file}  (${source.split('\n').length} -> ${printed.split('\n').length} lines, ${moved} top-level statements moved)`)
    }
}

process.exitCode = failed ? 1 : 0;
