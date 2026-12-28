// engine.esx.js
// The highlighting engine the language definitions in this folder feed: it
// scans code once, left to right, and paints each token in the kind its
// language definition gives it (keyword, string, number, comment, function,
// type, constant, operator), in the colors of palette.esx.js. A language
// definition is data, not code:
//
//   { keywords: [...], types: [...], constants: [...],
//     lineComments: ['//'], blockComments: [['/*', '*/']],
//     lineStartComments: ['rem'],   comments only at the start of a line
//     multilineStrings: ['"""'], stringQuotes: ['"', "'"],
//     operators: '+-*/',            the characters painted as operators
//     wordPattern: /^\w+/,          what a word is, when not an identifier
//     ignoreCase: true,             words match in any case (SQL, batch)
//     markup: true,                 tags and attributes (XML, HTML)
//     preprocessor: true, capitalizeTypes: true,
//     allowStringPrefixes: true }
//
// The scan keeps two pieces of state between lines: an unfinished
// block comment and an unfinished multi-line string. Everything else
// is decided within the line: comments first (so a keyword inside a
// comment stays a comment), then strings (so a comment marker inside
// a string stays a string), then numbers, then words, then operators.
// A word is a keyword, a listed type or constant, an ALL_CAPS
// constant, a Capitalized type, a function when '(' follows it, or
// plain text.
//
// Intent, not perfection: this is a small scanner, not a parser. It
// knows no scopes, so a local variable named like a type is painted
// as a type, and a method call is painted like a function call. That
// matches how editor themes paint, which is the aim.

import { paint } from '../../console/ansi.esx.js';
import { styleFor } from './palette.esx.js';

const IDENTIFIER = /^[$A-Za-z_][$\w]*/;
const NUMBER = /^(?:0[xX][0-9A-Fa-f_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/;
const DIRECTIVE = /^\s*#\s*[A-Za-z_][\w-]*/;
const PREFIX_WORD = /^[fFrRbBuU]{1,3}$/;
const ALL_CAPS = /^[A-Z_][A-Z0-9_]*$/;
const DEFAULT_CONSTANTS = ['true', 'false', 'null', 'undefined', 'None', 'True', 'False', 'nil', 'nullptr', 'NULL', 'NaN', 'Infinity'];

/*
 * pairsOf
 * Normalizes [start, end] pairs and single delimiters (which both
 * start and end) into [start, end] pairs.
 */
function pairsOf(list /*:Array*/) /*:Array*/ {
    return (list ?? []).map((entry) => Array.isArray(entry) ? entry : [entry, entry]);
}

/*
 * scanQuoted
 * The end of the quoted string starting at start (one past its closing
 * quote), or -1 when the line ends first. A backslash escapes the
 * next character, and a doubled single quote is an escaped quote,
 * as SQL writes it.
 */
function scanQuoted(line /*:string*/, start /*:number*/, quote /*:string*/) /*:number*/ {
    let index = start + 1;

    scanning: while(index < line.length) {
        const character = line.charAt(index);

        if(character === '\\') {
            index += 2;

            continue scanning;
        }

        if(character === quote) {
            if(quote === "'" && line.charAt(index + 1) === "'") {
                index += 2;

                continue scanning;
            }

            return index + 1;
        }

        ++index;
    } // :scanning

    return -1;
}

/**
 * Makes a highlight function from one language definition. The
 * returned function paints a whole piece of code, line by line.
 *
 * @param {object} definition - a language definition (see the header)
 * @returns {function} highlight(code, colors) -> styled code
 */
export function createHighlighter(definition /*:object*/) /*:function*/ {
    const ignoreCase = definition.ignoreCase ?? false;
    const fold = (word /*:string*/) /*:string*/ => ignoreCase ? word.toLowerCase() : word;
    const wordsOf = (list /*:?Array*/) /*:Set*/ => new Set((list ?? []).map(fold));
    const keywords = wordsOf(definition.keywords);
    const types = wordsOf(definition.types);
    const constants = wordsOf([...DEFAULT_CONSTANTS, ...(definition.constants ?? [])]);
    const lineComments = definition.lineComments ?? ['//'];
    const lineStartComments = (definition.lineStartComments ?? []).map(fold);
    const blockComments = pairsOf(definition.blockComments);
    const multilineStrings = pairsOf(definition.multilineStrings);
    const stringQuotes = definition.stringQuotes ?? ['"', "'"];
    const operators = new Set([...(definition.operators ?? '+-*/%=<>!&|^~?:')]);
    const wordPattern = definition.wordPattern ?? IDENTIFIER;
    const preprocessor = definition.preprocessor ?? false;
    const capitalizeTypes = definition.capitalizeTypes ?? true;
    const allowStringPrefixes = definition.allowStringPrefixes ?? false;
    const markup = definition.markup ?? false;

    /*
     * startsLineComment
     * Whether a line is a comment by its first word (`rem`) or mark (`::`), after
     * any leading space and an `@`: a word marker must end there.
     */
    function startsLineComment(line /*:string*/) /*:boolean*/ {
        const text = fold(line.replace(/^\s*@?/, ''));

        return lineStartComments.some((marker) => text.startsWith(marker) && !(/\w$/.test(marker) && /^\w/.test(text.slice(marker.length))));
    }

    /*
     * multilineAt
     * The [start, end] multi-line string delimiter starting at a
     * position in the line, or null.
     */
    function multilineAt(line /*:string*/, at /*:number*/) /*:?Array*/ {
        pairs: for(const pair of multilineStrings) {
            if(line.startsWith(pair[0], at))
                return pair;
        }

        return null;
    }

    /*
     * highlightLine
     * Paints one line, carrying the block-comment and multi-line
     * string state across lines in state.
     */
    function highlightLine(line /*:string*/, state /*:object*/, colors /*:boolean*/) /*:string*/ {
        const paintKind = (text /*:string*/, kind /*:string*/) => {
            const style = styleFor(kind);

            return style !== '' && colors ? paint(text, style) : text;
        };

        let out = '';
        let index = 0;

        if(true
            && lineStartComments.length
            && state.blockEnd === null
            && state.stringEnd === null
            && startsLineComment(line)
        )
            return paintKind(line, 'comment');

        if(true
            && preprocessor
            && state.blockEnd === null
            && state.stringEnd === null
        ) {
            const directive = DIRECTIVE.exec(line);

            if(directive) {
                const text = directive[0];
                const leading = /^\s*/.exec(text)[0];

                out += leading + paintKind(text.trim(), 'keyword');
                index = text.length;
            }
        }

        scanning: while(index < line.length) {
            const rest = line.slice(index);

            // Inside a block comment: paint to its end, or to the
            // end of the line and stay inside it.
            if(state.blockEnd !== null) {
                const end = rest.indexOf(state.blockEnd);

                if(end < 0) {
                    out += paintKind(rest, 'comment');
                    index = line.length;
                } else {
                    const stop = end + state.blockEnd.length;

                    out += paintKind(rest.slice(0, stop), 'comment');
                    index += stop;
                    state.blockEnd = null;
                }

                continue scanning;
            }

            // Inside a multi-line string: the same, as a string.
            if(state.stringEnd !== null) {
                const end = rest.indexOf(state.stringEnd);

                if(end < 0) {
                    out += paintKind(rest, 'string');
                    index = line.length;
                } else {
                    const stop = end + state.stringEnd.length;

                    out += paintKind(rest.slice(0, stop), 'string');
                    index += stop;
                    state.stringEnd = null;
                }

                continue scanning;
            }

            // Markup: a tag paints as a type, its attribute names as
            // keywords, and its quoted values as strings. Text between
            // tags is plain. A '<' that does not start a tag falls
            // through to the ordinary scan below.
            if(markup && rest.charAt(0) === '<') {
                const tagMatch = /^<([!?\/]?)([A-Za-z][\w:.-]*)/.exec(rest);

                if(tagMatch) {
                    out += paintKind('<', 'operator');

                    if(tagMatch[1] !== '')
                        out += paintKind(tagMatch[1], 'operator');

                    out += paintKind(tagMatch[2], 'type');
                    index += tagMatch[0].length;

                    const closeAt = line.indexOf('>', index);
                    const bound = closeAt < 0 ? line.length : closeAt;

                    attributes: while(index < bound) {
                        const ch = line.charAt(index);

                        if(ch === '"' || ch === "'") {
                            const stop = scanQuoted(line, index, ch);
                            const end = stop < 0 || stop > bound ? bound : stop;

                            out += paintKind(line.slice(index, end), 'string');
                            index = end;

                            continue attributes;
                        }

                        const attrMatch = IDENTIFIER.exec(line.slice(index));

                        if(attrMatch) {
                            const afterAttr = index + attrMatch[0].length;
                            const isAttr = /^[ \t]*=/.test(line.slice(afterAttr));

                            out += paintKind(attrMatch[0], isAttr ? 'keyword' : 'plain');
                            index = afterAttr;

                            continue attributes;
                        }

                        out += operators.has(ch) ? paintKind(ch, 'operator') : ch;
                        ++index;
                    } // :attributes

                    if(closeAt >= 0) {
                        out += paintKind('>', 'operator');
                        index = closeAt + 1;
                    }

                    continue scanning;
                }
            }

            // A line comment takes the rest of the line.
            let isLineComment = false;

            markers: for(const marker of lineComments) {
                if(marker !== '' && rest.startsWith(marker)) {
                    isLineComment = true;

                    break markers;
                }
            }

            if(isLineComment) {
                out += paintKind(rest, 'comment');
                index = line.length;

                continue scanning;
            }

            // A block comment may start here.
            let opened = false;

            pairs: for(const pair of blockComments) {
                if(rest.startsWith(pair[0])) {
                    const end = rest.indexOf(pair[1], pair[0].length);

                    if(end < 0) {
                        out += paintKind(rest, 'comment');
                        state.blockEnd = pair[1];
                        index = line.length;
                    } else {
                        const stop = end + pair[1].length;

                        out += paintKind(rest.slice(0, stop), 'comment');
                        index += stop;
                    }

                    opened = true;

                    break pairs;
                }
            }

            if(opened)
                continue scanning;

            // A multi-line string may start here.
            const multiline = multilineAt(line, index);

            if(multiline !== null) {
                const end = rest.indexOf(multiline[1], multiline[0].length);

                if(end < 0) {
                    out += paintKind(rest, 'string');
                    state.stringEnd = multiline[1];
                    index = line.length;
                } else {
                    const stop = end + multiline[1].length;

                    out += paintKind(rest.slice(0, stop), 'string');
                    index += stop;
                }

                continue scanning;
            }

            // A quoted string on this line.
            let isQuote = false;

            quotes: for(const quote of stringQuotes) {
                if(rest.startsWith(quote)) {
                    const stop = scanQuoted(line, index, quote);

                    if(stop < 0) {
                        out += paintKind(rest, 'string');
                        index = line.length;
                    } else {
                        out += paintKind(line.slice(index, stop), 'string');
                        index = stop;
                    }

                    isQuote = true;

                    break quotes;
                }
            }

            if(isQuote)
                continue scanning;

            // A number.
            const number = NUMBER.exec(rest);

            if(number) {
                out += paintKind(number[0], 'number');
                index += number[0].length;

                continue scanning;
            }

            // A word, classified by the definition.
            const wordMatch = wordPattern.exec(rest);

            if(wordMatch) {
                const word = wordMatch[0];
                const afterWord = index + word.length;

                // A string prefix (f"...", r'...') makes the word
                // and its string one string token.
                if(allowStringPrefixes && PREFIX_WORD.test(word)) {
                    const pair = multilineAt(line, afterWord);

                    if(pair !== null) {
                        const end = rest.indexOf(pair[1], pair[0].length + word.length);

                        if(end < 0) {
                            out += paintKind(rest, 'string');
                            state.stringEnd = pair[1];
                            index = line.length;
                        } else {
                            const stop = end + pair[1].length;

                            out += paintKind(rest.slice(0, stop), 'string');
                            index += stop;
                        }

                        continue scanning;
                    }

                    const quote = line.charAt(afterWord);

                    if(stringQuotes.includes(quote)) {
                        const stop = scanQuoted(line, afterWord, quote);

                        if(stop < 0) {
                            out += paintKind(rest, 'string');
                            index = line.length;
                        } else {
                            out += paintKind(line.slice(index, stop), 'string');
                            index = stop;
                        }

                        continue scanning;
                    }
                }

                let kind = 'plain';

                if(keywords.has(fold(word)))
                    kind = 'keyword';
                else if(types.has(fold(word)))
                    kind = 'type';
                else if(constants.has(fold(word)))
                    kind = 'constant';
                else if(word.length > 1 && ALL_CAPS.test(word))
                    kind = 'constant';
                else if(capitalizeTypes && /^[A-Z]/.test(word))
                    kind = 'type';
                else if(index > 0 && line.charAt(index - 1) === '@')
                    kind = 'type';
                else if(/^[ \t]*\(/.test(line.slice(afterWord)))
                    kind = 'function';

                out += paintKind(word, kind);
                index = afterWord;

                continue scanning;
            }

            // An operator character.
            const character = line.charAt(index);

            out += operators.has(character) ? paintKind(character, 'operator') : character;
            ++index;
        } // :scanning

        return out;
    }

    return function highlight(code /*:string*/, colors /*:boolean*/ = true) /*:string*/ {
        const state = { blockEnd: null, stringEnd: null };

        return String(code ?? '').replace(/\r\n?/g, '\n').split('\n').map(function(line) {
            return highlightLine(line, state, colors !== false);
        }).join('\n');
    };
}
