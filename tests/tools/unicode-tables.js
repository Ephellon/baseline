// unicode-tables.js
// Regenerates the Unicode tables inside baseline.js from Node's own Unicode
// data: ID_Start / ID_Continue (between the /*@@ID_START@@*/ and
// /*@@ID_CONTINUE@@*/ markers), and the property-escape tables (§22.2.2.9:
// General_Category, the binary properties of Table 70, Script and
// Script_Extensions) after the /*@@UNICODE_PROPERTIES@@*/ and
// /*@@UNICODE_ALIASES@@*/ markers, and the normalization data after the
// /*@@COMBINING_CLASSES@@*/, /*@@CANONICAL_DECOMPOSITIONS@@*/ and
// /*@@COMPATIBILITY_DECOMPOSITIONS@@*/ markers, and the i flag's case tables
// after the /*@@CASE_UPPER@@*/ and /*@@CASE_FOLD@@*/ markers. Run it when the pinned Unicode
// version changes:
//
//     node tests/tools/unicode-tables.js
//
// The tables are part of baseline.js itself; this script is not a build step.
// Every name written is one Node accepts and that matches the same code
// points, so a name baseline knows always means what the spec says.

'use strict';

const fs   = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'baseline.js');

/*
 * ranges
 * Every maximal run of code points matching `pattern`, as [start, end] pairs.
 */
function ranges(pattern) {
    const out = [];
    let   start = -1;

    cps: for(let cp = 0; cp <= 0x110000; cp++) {
        const matches = cp < 0x110000 && pattern.test(String.fromCodePoint(cp));

        if(matches && start < 0)
            start = cp;

        if(!matches && start >= 0) {
            out.push([start, cp - 1]);
            start = -1;
        }
    }

    return out;
}

/*
 * encode
 * The compact table form baseline.js decodes: base-36 start, then "-" and the
 * base-36 length minus one for runs longer than one code point.
 */
function encode(list) {
    return list.map(([start, end]) => start.toString(36) + (start === end ? '' : '-' + (end - start).toString(36))).join(',');
}

/*
 * accepted
 * The pattern for a property escape, or null when Node refuses the name.
 */
function accepted(body) {
    try {
        return new RegExp(String.raw`^\p{` + body + '}$', 'u');
    } catch(error) {
        return null;
    }
}

// General_Category values: each short name with its long name and other
// aliases (PropertyValueAliases.txt), composites included.
const GENERAL_CATEGORY = {
    C: ['Other'], Cc: ['Control', 'cntrl'], Cf: ['Format'], Cn: ['Unassigned'], Co: ['Private_Use'], Cs: ['Surrogate']
    , L: ['Letter'], LC: ['Cased_Letter'], Ll: ['Lowercase_Letter'], Lm: ['Modifier_Letter'], Lo: ['Other_Letter'], Lt: ['Titlecase_Letter'], Lu: ['Uppercase_Letter']
    , M: ['Mark', 'Combining_Mark'], Mc: ['Spacing_Mark'], Me: ['Enclosing_Mark'], Mn: ['Nonspacing_Mark']
    , N: ['Number'], Nd: ['Decimal_Number', 'digit'], Nl: ['Letter_Number'], No: ['Other_Number']
    , P: ['Punctuation', 'punct'], Pc: ['Connector_Punctuation'], Pd: ['Dash_Punctuation'], Pe: ['Close_Punctuation'], Pf: ['Final_Punctuation'], Pi: ['Initial_Punctuation'], Po: ['Other_Punctuation'], Ps: ['Open_Punctuation']
    , S: ['Symbol'], Sc: ['Currency_Symbol'], Sk: ['Modifier_Symbol'], Sm: ['Math_Symbol'], So: ['Other_Symbol']
    , Z: ['Separator'], Zl: ['Line_Separator'], Zp: ['Paragraph_Separator'], Zs: ['Space_Separator']
};

// The binary properties of Table 70, with their aliases.
const BINARY = {
    ASCII: [], ASCII_Hex_Digit: ['AHex'], Alphabetic: ['Alpha'], Any: [], Assigned: [], Bidi_Control: ['Bidi_C'], Bidi_Mirrored: ['Bidi_M']
    , Case_Ignorable: ['CI'], Cased: [], Changes_When_Casefolded: ['CWCF'], Changes_When_Casemapped: ['CWCM'], Changes_When_Lowercased: ['CWL']
    , Changes_When_NFKC_Casefolded: ['CWKCF'], Changes_When_Titlecased: ['CWT'], Changes_When_Uppercased: ['CWU'], Dash: []
    , Default_Ignorable_Code_Point: ['DI'], Deprecated: ['Dep'], Diacritic: ['Dia'], Emoji: [], Emoji_Component: ['EComp'], Emoji_Modifier: ['EMod']
    , Emoji_Modifier_Base: ['EBase'], Emoji_Presentation: ['EPres'], Extended_Pictographic: ['ExtPict'], Extender: ['Ext'], Grapheme_Base: ['Gr_Base']
    , Grapheme_Extend: ['Gr_Ext'], Hex_Digit: ['Hex'], IDS_Binary_Operator: ['IDSB'], IDS_Trinary_Operator: ['IDST'], ID_Continue: ['IDC'], ID_Start: ['IDS']
    , Ideographic: ['Ideo'], Join_Control: ['Join_C'], Logical_Order_Exception: ['LOE'], Lowercase: ['Lower'], Math: [], Noncharacter_Code_Point: ['NChar']
    , Pattern_Syntax: ['Pat_Syn'], Pattern_White_Space: ['Pat_WS'], Quotation_Mark: ['QMark'], Radical: [], Regional_Indicator: ['RI']
    , Sentence_Terminal: ['STerm'], Soft_Dotted: ['SD'], Terminal_Punctuation: ['Term'], Unified_Ideograph: ['UIdeo'], Uppercase: ['Upper']
    , Variation_Selector: ['VS'], White_Space: ['space'], XID_Continue: ['XIDC'], XID_Start: ['XIDS']
};

const tables  = {};
const aliases = {};

/*
 * name
 * Records `form` as a name of table `key` when Node accepts it and it matches
 * the same code points.
 */
function name(form, key) {
    const pattern = accepted(form);

    if(pattern != null && encode(ranges(pattern)) === tables[key])
        aliases[form] = key;
}

shorts: for(const short of Object.keys(GENERAL_CATEGORY)) {
    const key = 'gc:' + short;

    tables[key] = encode(ranges(accepted('General_Category=' + short)));

    values: for(const value of [short].concat(GENERAL_CATEGORY[short]))
        forms: for(const form of [value, 'gc=' + value, 'General_Category=' + value])
            name(form, key);
}

properties: for(const property of Object.keys(BINARY)) {
    const key = 'b:' + property;

    tables[key] = encode(ranges(accepted(property)));

    forms: for(const form of [property].concat(BINARY[property]))
        name(form, key);
}

// Scripts: every four-letter code Node knows, then the long name Intl gives it
// (a long name Node refuses, or that means something else, is left out).
const display = new Intl.DisplayNames(['en'], { type: 'script' });

first_letter: for(let a = 65; a <= 90; a++)
    second_letter: for(let b = 97; b <= 122; b++)
    third_letter: for(let c = 97; c <= 122; c++)
    fourth_letter: for(let d = 97; d <= 122; d++) {
    const code = String.fromCharCode(a, b, c, d);

    if(accepted('Script=' + code) == null)
        continue fourth_letter;

    let long = null;

    try {
        long = display.of(code).replace(/[ -]/g, '_');
    } catch(error) {
        /* INTENTIONALLY LEFT BLANK */
    }

    looping: for(const [property, short] of [['Script', 'sc'], ['Script_Extensions', 'scx']]) {
        const key = short + ':' + code;

        tables[key] = encode(ranges(accepted(property + '=' + code)));

        values: for(const value of long != null ? [code, long] : [code])
            forms: for(const form of [short + '=' + value, property + '=' + value])
                name(form, key);
    }
}

// Normalization (String.prototype.normalize, §22.1.3.15; UAX #15). Node does
// not expose the canonical combining classes, but canonical ordering shows
// them: NFD swaps two adjacent marks exactly when the first has the higher
// class. The table stores each class as its rank among the classes in use,
// which orders and compares the same way.
const char = String.fromCodePoint;
const nfd  = (text) => text.normalize('NFD');
const nfc  = (text) => text.normalize('NFC');
const mark = [];

cps: for(let cp = 0; cp < 0x110000; cp++) {
    if(cp >= 0xD800 && cp <= 0xDFFF)
        continue cps;

    const text = char(cp);

    // A non-starter moves before U+0301 (class 230) or after U+0334 (class 1).
    if(nfd(text) === text && (nfd('́' + text) === text + '́' || nfd(text + '̴') === '̴' + text))
        mark.push(cp);
}

const order = (a, b) => nfd(char(a) + char(b)) === char(b) + char(a) ? 1 : nfd(char(b) + char(a)) === char(a) + char(b) ? -1 : 0;

mark.sort((a, b) => order(a, b) || a - b);

const ranks = [];

entries: for(const [index, cp] of mark.entries()) {
    if(index === 0 || order(mark[index - 1], cp) !== 0)
        ranks.push([]);

    ranks[ranks.length - 1].push(cp);
}

const runs = (list) => list.slice().sort((a, b) => a - b).reduce((out, cp) => {
    const last = out[out.length - 1];

    if(last != null && last[1] === cp - 1)
        last[1] = cp;
    else
        out.push([cp, cp]);

    return out;
}, []);

const classText = ranks.map((list, index) => (index + 1).toString(36) + ':' + encode(runs(list))).join(';');

// Canonical decompositions, Hangul syllables aside (UAX #15 computes those):
// "cp=first second" for a primary composite, which composes back from that
// pair; "cp:full" for the rest, which never compose. Compatibility ones list
// the full NFKD of each code point whose NFKD differs from its NFD.
const canonical     = [];
const compatibility = [];
const points        = (text) => [...text].map((each) => each.codePointAt(0).toString(36)).join(' ');

cps: for(let cp = 0; cp < 0x110000; cp++) {
    if((cp >= 0xD800 && cp <= 0xDFFF) || (cp >= 0xAC00 /* <HANGUL SYLLABLE GA> */ && cp <= 0xD7A3 /* <HANGUL SYLLABLE HIH> */))
        continue cps;

    const text = char(cp), full = [...nfd(text)];

    if(text.normalize('NFKD') !== full.join(''))
        compatibility.push(cp.toString(36) + ':' + points(text.normalize('NFKD')));

    if(full.join('') === text)
        continue cps;

    if(nfc(text) !== text) {
        canonical.push(cp.toString(36) + ':' + points(full.join('')));

        continue cps;
    }

    // The pair is the last code point of the decomposition and the composite
    // the rest composes to; it must compose back to `cp` alone.
    const first = nfc(full.slice(0, -1).join('')), second = full[full.length - 1];

    if(false
        || [...first].length !== 1
        || nfc(first + second) !== text
        || nfd(first + second) !== full.join('')
    )
        throw new Error('no composition pair for U+' + cp.toString(16));

    canonical.push(cp.toString(36) + '=' + points(first + second));
}

// The i flag's case tables (§22.2.2.7.3 Canonicalize), as "start:delta", or
// "start:delta:count" for a run of code points that all move by the same delta,
// or "start:delta:count:step" when they are `step` apart, all in base 36.
// CASE_UPPER gives each code unit its Canonicalize without u or v: toUppercase,
// kept when it gives more than one unit or leaves ASCII for it. CASE_FOLD gives
// the classes simple case folding makes, as Node's own /iu reads them: each
// code point that folds with others maps to one member of their class, the one
// the others' upper case lowers to where it can, so two code points fold alike
// exactly when Node matches them.
function caseText(map) {
    const keys = [...map.keys()].sort((a, b) => a - b), out = [];

    runs: for(let index = 0; index < keys.length;) {
        const start = keys[index], delta = map.get(start) - start;
        let count = 1, step = 1;

        steps: for(const each of [1, 2]) {
            let length = 1;

            extending: while(true
                && index + length < keys.length
                && keys[index + length] === start + length * each
                && map.get(keys[index + length]) - keys[index + length] === delta
            )
                ++length;

            if(length > count) {
                count = length;
                step  = each;
            }
        }

        out.push(start.toString(36) + ':' + delta.toString(36) + (count > 1 ? ':' + count.toString(36) + (step > 1 ? ':' + step.toString(36) : '') : ''));
        index += count;
    }

    return out.join(',');
}

const upper = new Map();

units: for(let cp = 0; cp <= 0xFFFF; cp++) {
    const mapped = String.fromCharCode(cp).toUpperCase();

    if(true
        && mapped.length === 1
        && mapped.charCodeAt(0) !== cp
        && !(cp >= 128 && mapped.charCodeAt(0) < 128)
    )
        upper.set(cp, mapped.charCodeAt(0));
}

const cased = [];

cased: for(let cp = 0; cp < 0x110000; cp++) {
    if(cp >= 0xD800 && cp <= 0xDFFF)
        continue cased;

    if(char(cp).toLowerCase() !== char(cp) || char(cp).toUpperCase() !== char(cp))
        cased.push(cp);
}

const everyCased = cased.map((cp) => char(cp)).join('');
const folded     = new Map();
const classOf    = new Map();

classes: for(const cp of cased) {
    if(classOf.has(cp))
        continue classes;

    const members = [], finder = new RegExp('\\u{' + cp.toString(16) + '}', 'giu');
    let match;

    while((match = finder.exec(everyCased)))
        members.push(match[0].codePointAt(0));

    if(members.length < 2)
        continue classes;

    const lowered = members.map((member) => char(member).toUpperCase()).filter((text) => [...text].length === 1).map((text) => text.toLowerCase().codePointAt(0));
    const chosen  = lowered.find((each) => members.includes(each)) ?? Math.min(...members);

    member: for(const member of members) {
        classOf.set(member, chosen);

        if(member !== chosen)
            folded.set(member, chosen);
    }
}

// Each class must be closed: a member of two classes would fold two ways. And
// what a code unit upper-cases to must be its own upper case, so the code units
// mapped to one value are all of that value's class.
checks: for(const [member, chosen] of folded)
    if(folded.has(chosen) || classOf.get(member) !== chosen)
        throw new Error('case classes overlap at U+' + member.toString(16));

uppers: for(const [unit, mapped] of upper)
    if(upper.has(mapped))
        throw new Error('upper case chains at U+' + unit.toString(16));

const quote     = (text) => "'" + text + "'";
const tableText = '{ ' + Object.keys(tables).sort().map((key) => quote(key) + ': ' + quote(tables[key])).join(', ') + ' }';
const aliasText = '{ ' + Object.keys(aliases).sort().map((key) => quote(key) + ': ' + quote(aliases[key])).join(', ') + ' }';

let text = fs.readFileSync(FILE, 'utf8');

text = text.replace(/\/\*@@ID_START@@\*\/'[^']*'/, `/*@@ID_START@@*/'${encode(ranges(/\p{ID_Start}/u))}'`);
text = text.replace(/\/\*@@ID_CONTINUE@@\*\/'[^']*'/, `/*@@ID_CONTINUE@@*/'${encode(ranges(/\p{ID_Continue}/u))}'`);
text = text.replace(/\/\*@@UNICODE_PROPERTIES@@\*\/\{[^}]*\}/, ($0, $$, $_) => '/*@@UNICODE_PROPERTIES@@*/' + tableText);
text = text.replace(/\/\*@@UNICODE_ALIASES@@\*\/\{[^}]*\}/, ($0, $$, $_) => '/*@@UNICODE_ALIASES@@*/' + aliasText);
text = text.replace(/\/\*@@COMBINING_CLASSES@@\*\/'[^']*'/, ($0, $$, $_) => `/*@@COMBINING_CLASSES@@*/'${classText}'`);
text = text.replace(/\/\*@@CANONICAL_DECOMPOSITIONS@@\*\/'[^']*'/, ($0, $$, $_) => `/*@@CANONICAL_DECOMPOSITIONS@@*/'${canonical.join(',')}'`);
text = text.replace(/\/\*@@COMPATIBILITY_DECOMPOSITIONS@@\*\/'[^']*'/, ($0, $$, $_) => `/*@@COMPATIBILITY_DECOMPOSITIONS@@*/'${compatibility.join(',')}'`);
text = text.replace(/\/\*@@CASE_UPPER@@\*\/'[^']*'/, ($0, $$, $_) => `/*@@CASE_UPPER@@*/'${caseText(upper)}'`);
text = text.replace(/\/\*@@CASE_FOLD@@\*\/'[^']*'/, ($0, $$, $_) => `/*@@CASE_FOLD@@*/'${caseText(folded)}'`);

fs.writeFileSync(FILE, text);
console.log(`Unicode ${process.versions.unicode} tables written to baseline.js: ${Object.keys(tables).length} tables, ${Object.keys(aliases).length} names`);
console.log(`normalization: ${mark.length} non-starters in ${ranks.length} classes, ${canonical.length} canonical and ${compatibility.length} compatibility decompositions`);
