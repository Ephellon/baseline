// highlight.esx.js
// Colors JavaScript for the console: `xscript //highlight FILE` prints FILE this way,
// and `xscript //highlight:lines FILE` numbers its lines too.
//
// This file is meant to be changed. Pick a color in COLORS below, save, and run
//
//     xscript //highlight highlight\highlight.esx.js
//
// to see your change at once, on this very file. Nothing else needs to change.
// The colors follow the ideas of the "Base16 Tomorrow Dark" theme: purple keywords,
// green strings, orange numbers, red variables, yellow classes, blue functions.

// ---------------------------------------------------------------------------------
// 1. What each kind of word looks like.
//
//    Each line pairs a kind of word with a color from PALETTE (part 2). A color can
//    have a style in front of it, too: 'bold purple', 'underline red', 'italic gray'.
//    'plain' leaves the console's own color.
// ---------------------------------------------------------------------------------
export const COLORS = {
    keyword:       'purple'  // words of the language: if, else, for, return, const, class, new, await
    , string:      'green'   // text in quotes: "hello", 'hello', `hello ${name}`
    , number:      'orange'  // 42, 3.14, 0xFF, 1_000, 10n
    , constant:    'orange'  // true, false, null, undefined, NaN, Infinity, and NAMES_IN_CAPITALS
    , variable:    'red'     // the names you make up (count, total), and this and #private names
    , type:        'yellow'  // names that start with a capital: classes and constructors (Map, Counter)
    , function:    'blue'    // a name right before "(": a function you call or define, or a method
    , property:    'plain'   // a name right after a dot: item.price
    , operator:    'aqua'    // + - * / = == => && || ? : and the others
    , regex:       'aqua'    // regular expressions: /\d+/g
    , punctuation: 'plain'   // ( ) [ ] { } , ; and the dot
    , comment:     'gray'    // notes for people: // like this, and /* like this */
    , lineNumber:  'gray'    // the numbers down the left side, with //highlight:lines
};

// ---------------------------------------------------------------------------------
// 2. The colors a console can show, by name.
//
//    The numbers are the codes a console understands (ANSI "SGR" codes). A console has
//    16 colors, so 'orange' is its dark yellow. Add a name of your own here, and then
//    use it in COLORS.
// ---------------------------------------------------------------------------------
export const PALETTE = {
    plain:     null    // no color: the console's own
    , black:   '30'
    , red:     '31'
    , green:   '32'
    , orange:  '33'    // a dark yellow: consoles have no orange
    , navy:    '34'
    , purple:  '35'
    , aqua:    '36'
    , silver:  '37'
    , gray:    '90'
    , pink:    '91'    // a bright red
    , lime:    '92'    // a bright green
    , yellow:  '93'
    , blue:    '94'    // a bright blue, easier to read than navy on black
    , magenta: '95'
    , cyan:    '96'
    , white:   '97'
};

// STYLES can go in front of a color: 'bold purple'.
export const STYLES = {
    bold:        '1'
    , dim:       '2'
    , italic:    '3'
    , underline: '4'
};

// ---------------------------------------------------------------------------------
// 3. Which words are which. A word in more than one list takes the first list's kind.
// ---------------------------------------------------------------------------------

/**
 * A set of words, from one string with spaces between them.
 *
 * @param {string} list
 * @returns {Set}
 */
function words(list /*:string*/) /*:Set*/ {
    return new Set(list.split(' '));
}

// The language's own words.
const KEYWORDS = words('async await break case catch class const continue debugger default delete do else enum export extends finally for function if import in instanceof let new return static switch throw try typeof var void while with yield');

// Words that are keywords only where one fits: `x of list`, `from "./file.js"`, `a as b`,
// and `get` / `set` before a member's name.
const SOMETIMES = words('of from as get set');

// Values that never change.
const CONSTANTS = words('true false null undefined NaN Infinity');

// Names that mean "the object at hand".
const SELVES = words('this super arguments');

// After these words a "/" starts a regular expression, not a division: `return /x/`.
const BEFORE_VALUE = words('return typeof instanceof in of new delete void throw case do else yield await');

// After `if (...)`, `while (...)`, `for (...)` and `with (...)` comes a statement, which may
// start with a regular expression.
const CONTROL = words('if while for with');

// These marks are punctuation; every other mark is an operator.
const PUNCTUATION = words('( ) [ ] { } , ; .');

// ---------------------------------------------------------------------------------
// 4. How it works. You don't need to read on to change the colors.
// ---------------------------------------------------------------------------------

// ESC starts each color code; RESET goes back to the console's own color.
const ESC   = String.fromCharCode(27) + '[';
const RESET = ESC + '0m';

/**
 * The console codes for one of COLORS' values: its color and any styles before it.
 *
 * @param {string} look - 'purple', 'bold purple', 'plain'
 * @returns {?string} the codes, or null for none
 */
function codesFor(look /*:string*/) /*:?string*/ {
    const codes = [];

    names: for(const name of String(look).trim().split(/\s+/)) {
        if(Object.prototype.hasOwnProperty.call(STYLES, name))
            codes.push(STYLES[name]);
        else if(Object.prototype.hasOwnProperty.call(PALETTE, name) && PALETTE[name] !== null)
            codes.push(PALETTE[name]);
    } // :names

    return codes.length ? ESC + codes.join(';') + 'm' : null;
}

/**
 * Splits source text into pieces, each with its kind: the tokens baseline's lexer
 * reads, the comments it collects, and the space between them (kind null). The lexer
 * is the parser's, which asks it at each `/` whether a value may start there; here the
 * token before decides, as editors decide. Where the lexer gives up (an unfinished
 * string), the rest of the text is one plain piece.
 *
 * @param {string} source
 * @returns {Array} pieces: { kind, start, end }
 */
export function pieces(source /*:string*/) /*:Array*/ {
    const lexer     = new baseline.internals.Lexer(source, { module: true, proposals: true })
        , tokens    = []
        , templates = []  // the brace depth at each open `${`, innermost last
        , parens    = []; // for each open `(`, whether it follows if, while, for or with

    let state        = { pos: 0, line: 1, lineStart: 0 }
        , braces       = 0
        , afterControl = false
        , stopped      = source.length;

    read: while(true) {
        let token;

        try {
            token = lexer.next(state, valueMayStart(tokens[tokens.length - 1], afterControl));

            // A `}` that closes a template's `${ ... }` continues the template.
            if(true
                && token.type === 'punct'
                && token.value === '}'
                && templates.length
                && templates[templates.length - 1] === braces
            ) {
                templates.pop();
                token = lexer.continueTemplate({ pos: token.end, line: token.line, lineStart: token.endLineStart }, token.start);
            }
        } catch(error) {
            stopped = state.pos;

            break read;
        }

        if(token.type === 'eof')
            break read;

        afterControl = false;

        if(token.type === 'template' && !token.tail)
            templates.push(braces);

        if(token.type === 'punct') {
            if(token.value === '{') {
                ++braces
            } else if(token.value === '}') {
                --braces
            } else if(token.value === '(') {
                const before = tokens[tokens.length - 1];

                parens.push(before !== void null && before.type === 'name' && CONTROL.has(before.value));
            } else if(token.value === ')') {
                afterControl = parens.length > 0 && parens.pop()
            }
        }

        tokens.push(token);
        state = { pos: token.end, line: token.endLine, lineStart: token.endLineStart };
    } // :read

    const found = [];

    kinds: for(let index = 0; index < tokens.length; ++index)
        found.push(...piecesOf(tokens, index, source));

    comments: for(const comment of lexer.comments)
        if(comment.start < stopped)
            found.push({ kind: 'comment', start: comment.start, end: Math.min(comment.end, stopped) });

    found.sort((a, b) => a.start - b.start);

    // The space between pieces, and the rest after a stop, are plain.
    const all = [];

    let at = 0;

    fill: for(const piece of found) {
        if(piece.start > at)
            all.push({ kind: null, start: at, end: piece.start });

        all.push(piece);
        at = piece.end;
    } // :fill

    if(at < source.length)
        all.push({ kind: null, start: at, end: source.length });

    return all;
}

/**
 * Whether a value may start after a token, so that `/` begins a regular expression.
 *
 * @param {?object} token        - the token before, if any
 * @param {boolean} afterControl - it is the `)` of `if (...)` or another such
 * @returns {boolean}
 */
function valueMayStart(token /*:?object*/, afterControl /*:boolean*/) /*:boolean*/ {
    if(token === void null)
        return true;

    switch(token.type) {
        case 'name': {
            return BEFORE_VALUE.has(token.value)
        } break;

        case 'template': {
            return !token.tail
        } break;

        case 'punct': {
            if(token.value === ')')
                return afterControl;

            return token.value !== ']' && token.value !== '++' && token.value !== '--';
        } break;

        default: {
            return false
        } break;
    } // :switch token.type
}

/**
 * The pieces of one token, with their kinds. A name's kind depends on its neighbors:
 * after a dot it is a property, or a method when "(" follows; before "(" a function.
 * A template's `}` and `${` are operators, the rest of it a string.
 *
 * @param {Array} tokens
 * @param {number} index
 * @param {string} source
 * @returns {Array}
 */
function piecesOf(tokens /*:Array*/, index /*:number*/, source /*:string*/) /*:Array*/ {
    const token = tokens[index]
        , before = tokens[index - 1]
        , after  = tokens[index + 1]
        , is     = (other, type, value) => other !== void null && other.type === type && (value === void null || other.value === value);

    switch(token.type) {
        case 'string': {
            return [{ kind: 'string', start: token.start, end: token.end }]
        } break;

        case 'number':
        case 'bigint': {
            return [{ kind: 'number', start: token.start, end: token.end }]
        } break;

        case 'regex': {
            return [{ kind: 'regex', start: token.start, end: token.end }]
        } break;

        case 'private': {
            return [{ kind: is(after, 'punct', '(') ? 'function' : 'variable', start: token.start, end: token.end }]
        } break;

        case 'template': {
            const opens  = source.charAt(token.start) === '}' ? 1 : 0
                , closes = token.tail ? 0 : 2
                , parts  = [];

            if(opens)
                parts.push({ kind: 'operator', start: token.start, end: token.start + 1 });

            parts.push({ kind: 'string', start: token.start + opens, end: token.end - closes });

            if(closes)
                parts.push({ kind: 'operator', start: token.end - 2, end: token.end });

            return parts;
        } break;

        case 'punct': {
            return [{ kind: PUNCTUATION.has(token.value) ? 'punctuation' : 'operator', start: token.start, end: token.end }]
        } break;

        default: {
            // A template right after a name, starting with its backquote, is tagged by it: html`<b>`.
            const tagged = is(after, 'template') && source.charAt(after.start) === '`';

            return [{ kind: nameKind(token.value, before, after, tagged, is), start: token.start, end: token.end }];
        } break;
    } // :switch token.type
}

/**
 * The kind of a name, by the word itself and the tokens around it.
 *
 * @param {string} name
 * @param {?object} before
 * @param {?object} after
 * @param {boolean} tagged  - a template follows, which the name tags
 * @param {function} is     - (token, type, value) tests a neighbor
 * @returns {string}
 */
function nameKind(name /*:string*/, before /*:?object*/, after /*:?object*/, tagged /*:boolean*/, is /*:function*/) /*:string*/ {
    const calls = is(after, 'punct', '(') || tagged;

    if(is(before, 'punct', '.') || is(before, 'punct', '?.'))
        return calls ? 'function' : /^[A-Z][A-Z0-9_]+$/.test(name) ? 'constant' : 'property';

    // `{ default: 1 }` and `{ if: 2 }` are keys, not keywords.
    if(is(after, 'punct', ':') && (is(before, 'punct', '{') || is(before, 'punct', ',')))
        return 'property';

    if(KEYWORDS.has(name))
        return 'keyword';

    if(SOMETIMES.has(name) && sometimesKeyword(name, before, after, is))
        return 'keyword';

    if(CONSTANTS.has(name))
        return 'constant';

    if(SELVES.has(name))
        return 'variable';

    if(/^[A-Z][A-Z0-9_]+$/.test(name))
        return 'constant';

    if(/^[A-Z]/.test(name))
        return 'type';

    if(calls || is(before, 'name', 'function'))
        return 'function';

    return 'variable';
}

/**
 * Whether one of SOMETIMES is a keyword where it stands.
 *
 * @param {string} name
 * @param {?object} before
 * @param {?object} after
 * @param {function} is
 * @returns {boolean}
 */
function sometimesKeyword(name /*:string*/, before /*:?object*/, after /*:?object*/, is /*:function*/) /*:boolean*/ {
    const named = after !== void null && (after.type === 'name' || after.type === 'private' || after.type === 'string' || is(after, 'punct', '[') || is(after, 'punct', '{') || is(after, 'punct', '*'));

    switch(name) {
        case 'of': {
            return before !== void null && (before.type === 'name' || is(before, 'punct', ']') || is(before, 'punct', '}')) && after !== void null && !is(after, 'punct', ')') && !is(after, 'punct', '=')
        } break;

        case 'from': {
            return after !== void null && after.type === 'string'
        } break;

        case 'as': {
            return before !== void null && (before.type === 'name' || is(before, 'punct', '*')) && named
        } break;

        default: {
            // get and set before a member's name: `get total() {}`.
            return named && !is(after, 'punct', '{')
        } break;
    } // :switch name
}

/**
 * Colors source text for the console.
 *
 * @param {string} source
 * @param {?object} options - { colors: paint the text (default true),
 *                            lineNumbers: number the lines (default false) }
 * @returns {string[]} the lines, each ready to print
 */
export function highlight(source /*:string*/, options /*:?object*/ = void null) /*:string[]*/ {
    const colors  = !options || options.colors !== false
        , numbers = !!options && options.lineNumbers === true
        , lines   = []
        , count   = source.split(/\r\n|[\r\n\u2028\u2029]/).length
        , width   = String(count).length + 1;

    let current = '';

    const paint = (text, kind) => {
        const codes = colors && kind !== null ? codesFor(COLORS[kind] || 'plain') : null;

        return text === '' || codes === null ? text : codes + text + RESET;
    };

    const finish = () => {
        const number = String(lines.length + 1);

        lines.push(numbers ? paint(' '.repeat(width - number.length) + number + '|', 'lineNumber') + current : current);
        current = '';
    };

    // A piece that spans lines (a comment, a template) is painted line by line, so a
    // line number never takes its color.
    pieces: for(const piece of pieces(source)) {
        const parts = source.slice(piece.start, piece.end).split(/\r\n|[\r\n\u2028\u2029]/);

        parts: for(let index = 0; index < parts.length; ++index) {
            if(index > 0)
                finish();

            current += paint(parts[index], piece.kind);
        } // :parts
    } // :pieces

    finish();

    // A file that ends with a line break has no last line to number.
    if(/(\r\n|[\r\n\u2028\u2029])$/.test(source))
        lines.pop();

    return lines;
}
