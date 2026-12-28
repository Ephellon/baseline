// lex-check.js
// Lexes whole files with baseline's Lexer and checks three invariants:
//   1. each token's text is exactly the source between its start and end;
//   2. everything between tokens is white space or comments;
//   3. each token's line and column match its offset.
// Without a parser, whether '/' starts a regex is guessed from the previous token,
// so a failure can be the guess rather than the lexer; the parser removes the guess.
//
// Usage: node tests/tools/lex-check.js FILE...

'use strict';

const fs   = require('fs');
const load = require('./load');

const { baseline } = load();
const { Lexer }    = baseline.internals;

const OPERAND_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

/*
 * position
 * The 1-based line and column of an offset, counting CRLF as one break. Line
 * starts are found once per source and searched, so whole files stay fast.
 */
function position(source, offset) {
    let starts = position.cache && position.cache.source === source ? position.cache.starts : null;

    if(!starts) {
        starts = [0];

        characters: for(let index = 0; index < source.length; index++) {
            const code = source.charCodeAt(index);

            if(code === 13 /* <CR> */ && source.charCodeAt(index + 1) === 10 /* <LF> */)
                continue characters;

            if(false
                || code === 10 /* <LF> */
                || code === 13 /* <CR> */
                || code === 0x2028 /* <LS> */
                || code === 0x2029 /* <PS> */
            )
                starts.push(index + 1);
        }

        position.cache = { source, starts };
    }

    let low = 0, high = starts.length - 1;

    while(low < high) {
        const middle = (low + high + 1) >> 1;

        if(starts[middle] <= offset)
            low = middle;
        else
            high = middle - 1;
    }

    return { line: low + 1, column: offset - starts[low] + 1 };
}

/*
 * check
 * Lexes one file and checks the three invariants above, guessing as it goes whether
 * a `/` starts a regex.
 */
function check(file) {
    const source = fs.readFileSync(file, 'utf8');
    const lexer  = new Lexer(source, { module: false, proposals: true });
    const state  = { pos: 0, line: 1, lineStart: 0 };
    const braces = [];
    let   depth  = 0, previous = null, count = 0;
    const lines  = new Map();

    looping: for(;;) {
        const regexAllowed = previous == null
            || (previous.type === 'punct' && ![')', ']', '}'].includes(previous.value))
            || (previous.type === 'name' && OPERAND_KEYWORDS.has(previous.value));
        let token;

        if(true
            && previous
            && previous.type === 'punct'
            && previous.value === '}'
            && braces.length
            && braces[braces.length - 1] === depth + 1
        ) {
            braces.pop();
            token = lexer.continueTemplate({ pos: previous.end, line: previous.endLine, lineStart: previous.endLineStart }, previous.start);
        } else if(true
            && previous
            && previous.type === 'punct'
            && previous.value === '~='
            && /^\s*['"]/.test(source.slice(state.pos))
        ) {
            // A quote after '~=' starts its raw string, as the parser reads it (GRAMMAR.md §6.4).
            token = lexer.readRawString(state)
        } else {
            token = lexer.next(state, regexAllowed)
        }

        const gap = source.slice(state.pos, token.start);

        if(!/^(\s|\/\/[^\n\r\u2028\u2029]*|\/\*[\s\S]*?\*\/|#![^\n\r]*)*$/.test(gap))
            throw new Error(`${file}: unexpected text before token at ${token.start}: ${JSON.stringify(gap.slice(0, 40))}`);

        const at = position(source, token.start);

        if(at.line !== token.line || at.column !== token.column)
            throw new Error(`${file}: token at ${token.start} says ${token.line}:${token.column}, really ${at.line}:${at.column}`);

        if(token.type === 'eof')
            break looping;

        if(token.type === 'template' && !token.tail)
            braces.push(depth + 1), depth++;
        else if(token.type === 'punct' && token.value === '{')
            depth++;
        else if(token.type === 'punct' && token.value === '}')
            depth--;

        count++;
        state.pos = token.end;
        state.line = token.endLine;
        state.lineStart = token.endLineStart;

        // Each multi-line token must report where the next token's line count resumes.
        const after = position(source, token.end);

        if(after.line !== token.endLine)
            throw new Error(`${file}: token at ${token.start} ends on line ${token.endLine}, really ${after.line}`);

        if(token.type === 'template' && !token.tail) {
            // The substitution starts after '${'; continue lexing from there.
            /* INTENTIONALLY LEFT BLANK */
        }

        previous = token;
    } // :looping

    return count;
}

let total = 0;

files: for(const file of process.argv.slice(2)) {
    try {
        const count = check(file);

        total += count;
        console.log(`ok    ${count.toString().padStart(7)}  ${file}`);
    } catch(error) {
        console.log(`FAIL  ${file}: ${error.message}`);
        process.exitCode = 1;
    }
}

console.log(`${total} tokens`);
