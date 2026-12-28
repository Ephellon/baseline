// pattern-check.js
// Compares baseline's regular-expression validator with Node's: every pattern
// Node accepts must be accepted, and every pattern Node rejects must be rejected.
// Patterns come from the regex literals in the given files, plus edge cases.
//
// Usage: node tests/tools/pattern-check.js FILE...

'use strict';

const fs   = require('fs');
const load = require('./load');

const { baseline }                = load();
const { Lexer, parsePattern }     = baseline.internals;
const BACKSLASH                   = String.fromCharCode(92);

// Edge cases, written with B for a backslash so no editing tool can alter them.
const EDGES = [
    ['a{', ''], ['a{1', ''], ['a{2,1}', ''], ['{1}', ''], ['a{1}?', ''], ['x{,5}', ''],
    ['(?<a>x)Bk<a>', ''], ['(?<a>x)Bk<b>', ''], ['Bk', ''], ['Bk<a>', ''], ['(?<a>.)|(?<a>.)', ''], ['(?<a>.)(?<a>.)', ''],
    ['((?<a>.)|(?<b>.))(?<a>.)', ''], ['B1(a)', ''], ['B2(a)', ''], ['B8', ''], ['B01', ''], ['[B1]', ''], ['[Bd-a]', ''], ['[Bd-a]', 'u'],
    ['(?=a)*', ''], ['(?=a)*', 'u'], ['(?<=a)*', ''], ['Bc', ''], ['Bc', 'u'], ['[Bc_]', ''], ['Bcx', ''], ['Bu{41}', ''], ['Bu{41}', 'u'],
    ['Bu{110000}', 'u'], ['BuD83DBuDE00', 'u'], ['Bp{L}', 'u'], ['Bp{L}', ''], ['BP{Script=Greek}', 'u'], ['Bp', 'u'], ['B-', 'u'], ['[B-]', 'u'],
    ['(?i:a)', ''], ['(?-i:a)', ''], ['(?i-i:a)', ''], ['(?-:a)', ''], ['(?ii:a)', ''], ['(?x:a)', ''], ['(?', ''], ['(?:', ''], [')', ''], ['(', ''],
    [']', ''], [']', 'u'], ['}', ''], ['}', 'u'], ['[]', ''], ['[^]', ''], ['[z-a]', ''], ['a**', ''], ['a??', ''], ['^*', ''], ['$+', ''], ['Bb+', ''],
    ['[[a]--[b]]', 'v'], ['Bx4', ''], ['Bx4', 'u'], ['Bu12', ''], ['B/', 'u'], ['Ba', 'u'], ['Ba', ''], ['B', ''], ['a|', ''], ['|', ''], ['(?<𝑥>a)', ''],
    ['(?<aBu0062>a)', ''], ['(?<Bu{61}>a)', ''], ['(?<1a>a)', ''], ['(?<>a)', ''], ['B0', ''], ['B00', ''], ['B377', ''], ['B400', ''], ['[Bb]', 'u']
].map(([pattern, flags]) => [pattern.split('B').join(BACKSLASH), flags]);

/*
 * collect
 * Every regex literal in a file, found with the lexer and a previous-token guess
 * for whether '/' starts a regex.
 */
function collect(file, out) {
    const source = fs.readFileSync(file, 'utf8');
    const lexer  = new Lexer(source, { module: false, proposals: true });
    const state  = { pos: 0, line: 1, lineStart: 0 };
    const operandKeywords = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
    let previous = null;

    try {
        looping: for(;;) {
            const regexAllowed = previous == null
                || (previous.type === 'punct' && ![')', ']', '}'].includes(previous.value))
                || (previous.type === 'name' && operandKeywords.has(previous.value));
            const token = lexer.next(state, regexAllowed);

            if(token.type === 'eof')
                break looping;

            if(token.type === 'regex')
                out.push([token.pattern, token.flags]);

            state.pos = token.end;
            state.line = token.endLine;
            state.lineStart = token.endLineStart;
            previous = token;
        }
    } catch(error) {
        // A lexing failure here comes from the '/' guess; keep what was collected.
        /* INTENTIONALLY LEFT BLANK */
    }
}

const patterns = EDGES.slice();

files: for(const file of process.argv.slice(2))
    collect(file, patterns);

let agree = 0, disagree = 0;

patterns: for(const [pattern, flags] of patterns) {
    let nodeOk = true, oursOk = true, oursMessage = '';

    try {
        new RegExp(pattern, flags);
    } catch(error) {
        nodeOk = false;
    }

    try {
        parsePattern(pattern, flags, (message, offset) => {
            throw new SyntaxError(message + ' at ' + offset);
        });

        // A v-flag class's set operations are checked when the runtime's matcher
        // builds the pattern, which compiling a literal always does; a literal it
        // cannot run (an UnsupportedError) is still valid.
        if(flags.includes('v'))
            try {
                baseline('(/' + pattern + '/' + flags + ');');
            } catch(error) {
                // The runtime's own SyntaxError, so compared by name.
                if(error.name === 'SyntaxError')
                    throw error;
            }
    } catch(error) {
        oursOk = false;
        oursMessage = error.message;
    }

    if(nodeOk === oursOk) {
        agree++
    } else {
        disagree++;
        console.log(`${nodeOk ? 'REJECTED' : 'ACCEPTED'}  /${pattern}/${flags}  ${oursMessage}`);
    }
}

console.log(`${patterns.length} patterns: ${agree} agree, ${disagree} disagree`);
process.exitCode = disagree ? 1 : 0;
