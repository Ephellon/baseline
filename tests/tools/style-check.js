// style-check.js
// Reads baseline's own scripts and reports where they leave the style guide
// (docs/STYLEGUIDE.md), as docs/LINT.md plans it: one line a finding, then a
// count by rule. Errors make the exit code 1; warnings do not.
//
// Usage: node tests/tools/style-check.js [--phase=N] [--rule=ID] [--list] [--fix]
//                                        [--es3 | --esx | --node] [PATH...]
//
// With no paths it reads baseline's own files (FILES below). Given paths, files
// or folders, it reads those instead: a `.esx.js` file as ESX, any other `.js`
// file as Node code when it calls `require()` and as ES3 (cscript) when it does
// not, unless `--es3`, `--esx` or `--node` says otherwise.
//
// `--phase=N` runs the rules of phases 1 to N; without it, those of the phases
// the files are clean of (CLEAN_PHASE), so a finding is always new code. `--fix`
// makes the edits that cannot change what the code means (spacing, a trailing
// comma, tabs, `void null` for `undefined`, a second `var` of a name, the
// broken form of a long condition) and reports the rest.
//
// An exception is written where it happens, with its reason: after the code on
// the finding's line, or alone on the line above it.
//
//     // style: allow H-QUIRK-1 (the probe measures this quirk)

'use strict';

const fs   = require('fs');
const path = require('path');
const load = require('./load');

const { baseline }     = load();
const { parse, Lexer } = baseline.internals;

// The compiler's own warnings (a deprecated form, say) are not this check's.
baseline.warn = () => {
    /* INTENTIONALLY LEFT BLANK */
};

// A file's statement library ("use PATH.bsl") is read as JScript would read it.
baseline.loader = (file) => fs.readFileSync(file, 'utf8');

const ROOT = path.join(__dirname, '..', '..');

// The last phase whose rules baseline's files keep (docs/LINT.md, Phases).
const CLEAN_PHASE = 4;

// What the check reads with no paths: each a file or a folder, and its language.
// A tool file, and each file of a tool folder, is ES3 or Node code, as each one
// shows; an ESX folder's modules are its `.esx.js` files, at any depth.
const FILES = [
    ['baseline.js', 'es3']
    , ['xscript.js', 'es3']
    , ['run.js', 'es3']
    , ['compile.js', 'es3']
    , ['debugger/inspector.js', 'es3']
    , ['tests/tools', 'tool']
    , ['tests/harness', 'tool']
    , ['tests/probes', 'tool']
    , ['tests/all.js', 'tool']
    , ['tests/bible', 'esx']
    , ['console', 'esx']
    , ['crypto', 'esx']
    , ['debugger', 'esx']
    , ['domparser', 'esx']
    , ['encoding', 'esx']
    , ['fetch', 'esx']
    , ['jsonl', 'esx']
    , ['highlight', 'esx']
    , ['markdown', 'esx']
];

// Folders never read: copies, and what other tools keep.
const SKIPPED_FOLDERS = new Set(['dist', 'node_modules', 'backup', '.git']);

// The words JScript refuses as a property name written without quotes.
const RESERVED = new Set([
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends'
    , 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this'
    , 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with'
]);

// Methods ES3 lacks, by name: a call of one in an ES3 file is a polyfill's, or fails.
const LATER_METHODS = new Set([
    'forEach', 'map', 'filter', 'reduce', 'reduceRight', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'fill'
    , 'includes', 'flat', 'flatMap', 'trim', 'trimLeft', 'trimRight', 'trimStart', 'trimEnd', 'startsWith', 'endsWith', 'padStart'
    , 'padEnd', 'repeat', 'codePointAt', 'normalize', 'toISOString', 'replaceAll', 'matchAll', 'at'
]);

// Members of the ES3 globals that came later.
const LATER_STATICS = {
    Object: new Set(['keys', 'create', 'defineProperty', 'defineProperties', 'getPrototypeOf', 'setPrototypeOf', 'getOwnPropertyNames', 'getOwnPropertyDescriptor', 'getOwnPropertyDescriptors', 'getOwnPropertySymbols', 'freeze', 'seal', 'preventExtensions', 'isFrozen', 'isSealed', 'isExtensible', 'assign', 'entries', 'values', 'fromEntries', 'is', 'hasOwn'])
    , Array: new Set(['isArray', 'from', 'of'])
    , Date: new Set(['now'])
    , String: new Set(['fromCodePoint', 'raw'])
    , Number: new Set(['isNaN', 'isFinite', 'isInteger', 'isSafeInteger', 'parseFloat', 'parseInt', 'EPSILON', 'MAX_SAFE_INTEGER', 'MIN_SAFE_INTEGER'])
    , Math: new Set(['trunc', 'sign', 'log2', 'log10', 'cbrt', 'hypot', 'fround', 'imul', 'clz32', 'expm1', 'log1p', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'])
};

// Globals that came after ES3.
const LATER_GLOBALS = new Set([
    'JSON', 'Map', 'Set', 'WeakMap', 'WeakSet', 'WeakRef', 'FinalizationRegistry', 'Promise', 'Symbol', 'Reflect', 'Proxy', 'globalThis'
    , 'BigInt', 'ArrayBuffer', 'SharedArrayBuffer', 'DataView', 'Atomics', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array'
    , 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array', 'Intl'
    , 'queueMicrotask', 'structuredClone', 'AggregateError'
]);

const JSDOC_TAGS = new Set(['param', 'returns', 'throws', 'example', 'file']);

const FUNCTION_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ObjectMethod', 'ClassMethod', 'ClassPrivateMethod']);
const LOOP_TYPES     = new Set(['ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement']);
const FOR_TYPES      = new Set(['ForStatement', 'ForInStatement', 'ForOfStatement']);
const COMPARISONS    = new Set(['==', '===', '!=', '!==', '<', '>', '<=', '>=']);
const TESTED         = new Set(['IfStatement', 'WhileStatement', 'DoWhileStatement']);

// What may close a case's braces on their line: `} break;`, or another jump out
// of the case, `} return;` or `} continue loop;`.
const CASE_JUMPS = new Set(['BreakStatement', 'ReturnStatement', 'ContinueStatement']);

// The longest a function may be, in lines brace to brace, without a header
// comment (C-HEADER-1).
const HEADER_LINES = 10;

// Numbers a character code is compared with that stand for no character.
// The guide's own (128, 0xFFFF, 0x10FFFF), and the bounds of ASCII, Latin-1 and
// UTF-8's two-byte form.
const CODE_LIMITS = new Set([128, 0x7F, 0xFF, 0x800, 0xFFFF, 0x10000, 0x10FFFF]);

// The names the guide gives characters that are not printable ASCII.
const CHARACTER_NAMES = { 0: '<NUL>', 8: '<BS>', 9: '<TAB>', 10: '<LF>', 11: '<VT>', 12: '<FF>', 13: '<CR>', 32: '<SP>', 0x7F: '<DEL>', 0xA0: '<NBSP>', 0x200C: '<ZWNJ>', 0x200D: '<ZWJ>', 0x2028: '<LS>', 0x2029: '<PS>', 0xFEFF: '<ZWNBSP>' };

// Where a citation names no standard: the one a folder's modules implement.
const STANDARDS = { console: 'Console Standard' };

// Keys of a node that hold no child nodes.
const SKIPPED_KEYS = new Set(['features', 'flags', 'warnings', 'comments']);

const SNAKE_CASE  = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const CAMEL_CASE  = /^[a-z][a-zA-Z0-9$]*$/;
const UPPER_CASE  = /^[A-Z][A-Z0-9_]*$/;
const PASCAL_CASE = /^[A-Z][a-zA-Z0-9]*$/;
const SHORT_NAME  = /^[$_][\w$]*$/;

// A prefix in capitals and an underscore namespaces a file's globals: COVERAGE_hit.
const NAMESPACED  = /^[A-Z][A-Z0-9]*_[a-z$][a-zA-Z0-9$]*$/;
const EXCEPTION   = /^\s*style: allow ([A-Z]+-[A-Z0-9]+-\d+(?:\s*,\s*[A-Z]+-[A-Z0-9]+-\d+)*)\s*(?:\((.*)\))?\s*$/;

// -- Reading the files --

/*
 * walkFolder
 * The `.js` files in a folder, and in the folders within it when `deep`, but
 * never in SKIPPED_FOLDERS.
 */
function walkFolder(folder, deep, found) {
    const entries = fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

    entries: for(const entry of entries) {
        const full = path.join(folder, entry.name);

        if(entry.isDirectory()) {
            if(deep && !SKIPPED_FOLDERS.has(entry.name))
                walkFolder(full, deep, found);

            continue entries;
        }

        if(entry.name.endsWith('.js'))
            found.push(full);
    } // :entries

    return found;
}

/*
 * languageOf
 * A file's language from its name and text: ESX for a module of baseline's,
 * Node for a script that calls require(), and ES3 for one cscript runs.
 */
function languageOf(file) {
    if(file.endsWith('.esx.js'))
        return 'esx';

    return /\brequire\s*\(/.test(fs.readFileSync(file, 'utf8')) ? 'node' : 'es3';
}

/*
 * collect
 * The files to read, each with its language: baseline's own with no paths, or
 * the paths given, with `forced` as the language when one was named.
 */
function collect(paths, forced) {
    const found = [];

    if(paths.length) {
        given: for(const given of paths) {
            const full = path.resolve(given);

            if(fs.statSync(full).isDirectory()) {
                folder: for(const file of walkFolder(full, true, []))
                    found.push({ path: file, language: forced || languageOf(file) });

                continue given;
            }

            found.push({ path: full, language: forced || languageOf(full) });
        } // :given

        return found;
    }

    owned: for(const [name, kind] of FILES) {
        const full = path.join(ROOT, name);

        if(!fs.existsSync(full))
            continue owned;

        if(kind === 'es3') {
            found.push({ path: full, language: 'es3' });

            continue owned;
        }

        if(kind === 'tool') {
            const files = fs.statSync(full).isDirectory() ? walkFolder(full, false, []) : [full];

            tools: for(const file of files)
                found.push({ path: file, language: languageOf(file) });

            continue owned;
        }

        modules: for(const file of walkFolder(full, true, []))
            if(file.endsWith('.esx.js'))
                found.push({ path: file, language: 'esx' });
    } // :owned

    return found;
}

/*
 * children
 * A node's child nodes, in source order. A custom statement's use, kept as written
 * (keepUses), has what the caller wrote: its slots' expressions, a set use's value,
 * and its body; its definition is the library's.
 */
function children(node) {
    const list = [];

    if(node.type === 'CustomStatement' || node.type === 'CustomExpression') {
        slots: for(const slot of Object.values(node.slots))
            if(isNode(slot.expression))
                list.push(slot.expression);

        uses: for(const part of [node.value, node.body])
            if(isNode(part))
                list.push(part);

        return list.sort((a, b) => a.start - b.start);
    }

    keys: for(const key of Object.keys(node)) {
        const value = node[key];

        if(false
            || SKIPPED_KEYS.has(key)
            || value == null
            || typeof value !== 'object'
        )
            continue keys;

        if(Array.isArray(value)) {
            items: for(const item of value)
                if(isNode(item))
                    list.push(item);

            continue keys;
        }

        if(isNode(value))
            list.push(value);
    } // :keys

    return list.sort((a, b) => a.start - b.start);
}

/*
 * isNode
 * Whether a value is a syntax node: an object with a type and a place.
 */
function isNode(value) {
    return value != null && typeof value === 'object' && typeof value.type === 'string' && typeof value.start === 'number';
}

/*
 * tokenize
 * The file's tokens. Baseline's lexer needs to be told where a regular
 * expression starts and where a template goes on after a substitution, which the
 * tree says: a RegExpLiteral's start, and each later part of a TemplateLiteral,
 * which starts at the `}` that ends the substitution before it.
 */
function tokenize(file) {
    const regexStarts = new Set()
        , resumes     = new Set()
        , lexer       = new Lexer(file.source, { module: file.program.sourceType === 'module', proposals: true })
        , tokens      = [];

    nodes: for(const node of file.nodes) {
        if(node.type === 'RegExpLiteral')
            regexStarts.add(node.start);

        if(node.type === 'TemplateLiteral')
            node.quasis.slice(1).forEach((quasi) => resumes.add(quasi.start));
    } // :nodes

    let state = { pos: 0, line: 1, lineStart: 0 };

    reading: while(true) {
        let token = lexer.next(state, false);

        if(regexStarts.has(token.start))
            token = lexer.next(state, true);
        else if(true
            && token.type === 'punct'
            && token.value === '}'
            && resumes.has(token.start)
        )
            token = lexer.continueTemplate({ pos: token.start + 1, line: token.line, lineStart: token.endLineStart }, token.start);

        if(token.type === 'eof')
            break reading;

        tokens.push(token);
        state = { pos: token.end, line: token.endLine, lineStart: token.endLineStart };
    } // :reading

    return tokens;
}

/*
 * prepare
 * Reads a file and gathers what the rules look at: its tree, every node with its
 * parent, its tokens, its comments, its lines, and the names it declares.
 */
function prepare(entry) {
    const source = fs.readFileSync(entry.path, 'utf8')
        , file   = { path: entry.path, name: path.relative(ROOT, entry.path).split(path.sep).join('/'), language: entry.language, source };

    file.lines      = source.split(/\r\n|\n|\r/);
    file.lineStarts = [0];

    characters: for(let index = 0; index < source.length; ++index) {
        const code = source.charCodeAt(index);

        if(code === 13 /* <CR> */ && source.charCodeAt(index + 1) === 10 /* <LF> */)
            continue characters;

        if(code === 10 /* <LF> */ || code === 13 /* <CR> */)
            file.lineStarts.push(index + 1);
    } // :characters

    try {
        file.program = parse(source, { path: entry.path, keepUses: true });
    } catch(error) {
        file.error = error;

        return file;
    }

    file.nodes    = [];
    file.parents  = new Map();
    file.comments = file.program.comments;

    const stack = [[file.program, null]];

    walking: while(stack.length) {
        const [node, parent] = stack.pop()
            , list           = children(node);

        file.nodes.push(node);
        file.parents.set(node, parent);

        pushing: for(let index = list.length - 1; index >= 0; --index)
            stack.push([list[index], node]);
    } // :walking

    file.order    = new Map(file.nodes.map((node, index) => [node, index]));
    file.tokens   = tokenize(file);
    file.byStart  = new Map(file.tokens.map((token, index) => [token.start, index]));
    file.declared = declaredNames(file);

    // The lines a token is on, and the lines only comments are on.
    file.tokenLines = new Set();

    tokens: for(const token of file.tokens)
        lines: for(let line = token.line; line <= lineOf(file, Math.max(token.end - 1, token.start)); ++line)
            file.tokenLines.add(line);

    file.commentLines = new Set();

    comments: for(const comment of file.comments)
        lines: for(let line = comment.line; line <= lineOf(file, comment.end - 1); ++line)
            if(!file.tokenLines.has(line))
                file.commentLines.add(line);

    return file;
}

/*
 * declaredNames
 * Every name the file declares anywhere: its variables, functions, classes,
 * parameters and imports. A global of the same name is then not the global.
 */
function declaredNames(file) {
    const names = new Set();

    nodes: for(const node of file.nodes) {
        switch(node.type) {
            case 'VariableDeclarator': {
                bindingNames(node.id, names)
            } break;

            case 'FunctionDeclaration':
            case 'FunctionExpression':
            case 'ArrowFunctionExpression':
            case 'ObjectMethod':
            case 'ClassMethod': {
                if(true
                    && node.id != null
                    && node.type !== 'ObjectMethod'
                    && node.type !== 'ClassMethod'
                )
                    names.add(node.id.name);

                params: for(const param of node.params)
                    bindingNames(param, names);
            } break;

            case 'ClassDeclaration': {
                names.add(node.id.name)
            } break;

            case 'CatchClause': {
                if(node.param != null)
                    bindingNames(node.param, names);
            } break;

            case 'ImportSpecifier':
            case 'ImportDefaultSpecifier':
            case 'ImportNamespaceSpecifier': {
                names.add(node.local.name)
            } break;
        } // :nodes | switch node.type
    } // :nodes

    return names;
}

/*
 * bindingNames
 * The names a binding pattern declares, added to `names`.
 */
function bindingNames(pattern, names) {
    if(pattern == null)
        return names;

    switch(pattern.type) {
        case 'Identifier': {
            names.add(pattern.name)
        } break;

        case 'ObjectPattern': {
            properties: for(const property of pattern.properties)
                bindingNames(property.type === 'RestElement' ? property.argument : property.value, names);
        } break;

        case 'ArrayPattern': {
            elements: for(const element of pattern.elements)
                bindingNames(element, names);
        } break;

        case 'AssignmentPattern': {
            bindingNames(pattern.left, names)
        } break;

        case 'RestElement': {
            bindingNames(pattern.argument, names)
        } break;
    } // :switch pattern.type

    return names;
}

// -- Places --

/*
 * lineOf
 * The line an offset is on.
 */
function lineOf(file, offset) {
    let low  = 0
        , high = file.lineStarts.length - 1;

    while(low < high) {
        const middle = (low + high + 1) >> 1;

        if(file.lineStarts[middle] <= offset)
            low = middle;
        else
            high = middle - 1;
    }

    return low + 1;
}

/*
 * endLine
 * The line a node's last character is on.
 */
function endLine(file, node) {
    return lineOf(file, Math.max(node.end - 1, node.start));
}

/*
 * tokenAfter
 * The index of the first token that starts at or after an offset.
 */
function tokenAfter(file, offset) {
    let low  = 0
        , high = file.tokens.length;

    while(low < high) {
        const middle = (low + high) >> 1;

        if(file.tokens[middle].start < offset)
            low = middle + 1;
        else
            high = middle;
    }

    return low;
}

/*
 * operatorAfter
 * The index of the operator token `value` after an offset, past any closing
 * parentheses of the operand before it; -1 when it is not there.
 */
function operatorAfter(file, offset, value) {
    tokens: for(let index = tokenAfter(file, offset); index < file.tokens.length; ++index) {
        const token = file.tokens[index];

        if(token.value === value && (token.type === 'punct' || token.type === 'name'))
            return index;

        if(token.value !== ')')
            return -1;
    } // :tokens

    return -1;
}

/*
 * blankBetween
 * Whether a blank line lies after line `from` and before line `to`.
 */
function blankBetween(file, from, to) {
    lines: for(let line = from + 1; line < to; ++line)
        if(file.lines[line - 1].trim() === '' && !file.tokenLines.has(line))
            return true;

    return false;
}

/*
 * firstOnLine
 * Whether a token is the first on its line.
 */
function firstOnLine(file, index) {
    return index === 0 || file.tokens[index - 1].endLine < file.tokens[index].line;
}

/*
 * isPropertyName
 * Whether an identifier is a property's name, not a reference.
 */
function isPropertyName(file, node) {
    const parent = file.parents.get(node);

    if(parent == null)
        return false;

    switch(parent.type) {
        case 'MemberExpression':
        case 'OptionalMemberExpression': {
            return parent.property === node && !parent.computed
        }

        case 'ObjectProperty':
        case 'ObjectMethod':
        case 'ClassMethod':
        case 'ClassProperty': {
            return parent.key === node && !parent.computed
        }

        default: {
            return false
        }
    } // :switch parent.type
}

/*
 * isBoundary
 * Whether a node is where a walk up the tree stops: a function, the program, or
 * past the program.
 */
function isBoundary(node) {
    return node == null || FUNCTION_TYPES.has(node.type) || node.type === 'Program';
}

/*
 * functionOf
 * The function, or the program, a node belongs to.
 */
function functionOf(file, node) {
    let parent = file.parents.get(node);

    while(!isBoundary(parent))
        parent = file.parents.get(parent);

    return parent;
}

/*
 * isFunctionBody
 * Whether a block is a function's body.
 */
function isFunctionBody(file, block) {
    const parent = file.parents.get(block);

    return block.type === 'BlockStatement' && parent != null && FUNCTION_TYPES.has(parent.type) && parent.body === block;
}

/*
 * isTopLevel
 * Whether a list of statements is the file's own top level: the program's, or the
 * body of a function the program calls at once (the file's wrapper).
 */
function isTopLevel(file, list) {
    if(list.type === 'Program')
        return true;

    const fn = file.parents.get(list);

    if(!isFunctionBody(file, list) || fn.type !== 'FunctionExpression')
        return false;

    let call = file.parents.get(fn);

    if(call != null && call.type === 'MemberExpression')
        call = file.parents.get(call);

    const statement = call != null ? file.parents.get(call) : null;

    return call != null && call.type === 'CallExpression' && statement != null && statement.type === 'ExpressionStatement' && file.parents.get(statement).type === 'Program';
}

/*
 * statementLists
 * Every list of statements in the file: a program's, a block's, a case's.
 */
function statementLists(file) {
    const lists = [];

    nodes: for(const node of file.nodes) {
        if(false
            || node.type === 'Program'
            || node.type === 'BlockStatement'
            || node.type === 'StaticBlock'
        )
            lists.push({ owner: node, body: node.body });
        else if(node.type === 'SwitchCase')
            lists.push({ owner: node, body: node.consequent });
    } // :nodes

    return lists;
}

/*
 * descendants
 * The nodes inside a node, which follow it in the file's list until one starts
 * past its end.
 */
function descendants(file, node) {
    const list = [];

    nodes: for(let index = file.order.get(node) + 1; index < file.nodes.length && file.nodes[index].start < node.end; ++index)
        list.push(file.nodes[index]);

    return list;
}

/*
 * textOf
 * A node's source text.
 */
function textOf(file, node) {
    return file.source.slice(node.start, node.end);
}

// -- Phase 1: the JScript hazards --

/*
 * checkUndefined
 * H-UNDEFINED-1: no bare `undefined`, and `void 0` only in minified output.
 */
function checkUndefined(file, report) {
    nodes: for(const node of file.nodes) {
        if(true
            && node.type === 'Identifier'
            && node.name === 'undefined'
            && !isPropertyName(file, node)
        ) {
            report(node, "the bare identifier `undefined`, which a script can assign to: write `void null`", { start: node.start, end: node.end, text: tightly(file, node) ? "(void null)" : "void null" });

            continue nodes;
        }

        if(true
            && node.type === 'UnaryExpression'
            && node.operator === 'void'
            && node.argument.type === 'NumericLiteral'
        )
            report(node, "`void " + textOf(file, node.argument) + "` is the minified form: write `void null`", { start: node.argument.start, end: node.argument.end, text: "null" });
    } // :nodes
}

/*
 * tightly
 * Whether a value written in place of a name needs parentheses: as the object of
 * a member, a callee, or the left of `**`, a unary expression would bind
 * otherwise.
 */
function tightly(file, node) {
    const parent = file.parents.get(node);

    if(parent.type === 'MemberExpression' || parent.type === 'OptionalMemberExpression')
        return parent.object === node;

    if(parent.type === 'CallExpression' || parent.type === 'NewExpression')
        return parent.callee === node;

    return parent.type === 'BinaryExpression' && parent.operator === '**' && parent.left === node;
}

/*
 * checkVerticalTab
 * H-VTAB-1: no `\v` in a string or a regex, which JScript reads as the letter v.
 */
function checkVerticalTab(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'StringLiteral' && node.type !== 'RegExpLiteral')
            continue nodes;

        const raw = textOf(file, node);

        if(raw.charAt(0) === '@')
            continue nodes;

        characters: for(let index = 0; index < raw.length; ++index) {
            if(raw.charAt(index) !== '\\')
                continue characters;

            if(raw.charAt(index + 1) === 'v')
                report(node, "`\\v`, which JScript reads as the letter v: write `\\x0B`");

            ++index;
        } // :characters
    } // :nodes
}

/*
 * checkFunctions
 * H-FUNC-1: no function declared in a block, and no named function expression.
 */
function checkFunctions(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type === 'FunctionExpression' && node.id != null) {
            report(node, "the named function expression " + node.id.name + ", which JScript also declares outside it: leave it anonymous");

            continue nodes;
        }

        if(node.type !== 'FunctionDeclaration')
            continue nodes;

        const parent = file.parents.get(node);

        if(parent.type !== 'Program' && !isFunctionBody(file, parent))
            report(node, "the function " + node.id.name + " is declared inside a block, which JScript hoists whether or not the block runs");
    } // :nodes
}

/*
 * checkRedeclared
 * H-VAR-1: no name declared twice in one function. `var` has no block scope, and
 * JScript hoists a `catch` parameter into the function around it.
 */
function checkRedeclared(file, report) {
    nodes: for(const owner of file.nodes) {
        if(owner.type !== 'Program' && !FUNCTION_TYPES.has(owner.type))
            continue nodes;

        const seen  = new Map()
            , stack = owner.type === 'Program' ? owner.body.slice().reverse() : [owner.body];

        // The parameters, then everything inside but other functions.
        params: for(const param of owner.params || [])
            seen.set(param.name, param);

        // Records a name, or reports it when the function already has it.
        const declare = (name, node, fix) => {
            if(seen.has(name))
                report(node, name + " is declared twice in one function (first at line " + seen.get(name).line + ")", fix);
            else
                seen.set(name, node);
        };

        walking: while(stack.length) {
            const node = stack.pop();

            if(node.type === 'FunctionDeclaration') {
                declare(node.id.name, node);

                continue walking;
            }

            if(FUNCTION_TYPES.has(node.type))
                continue walking;

            if(node.type === 'VariableDeclaration' && node.kind === 'var') {
                // When the function has every name already, the fix drops the `var`:
                // the names stay the function's, and each value is assigned as it was.
                const parent = file.parents.get(node)
                    , again  = node.declarations.every((declarator) => declarator.id.type === 'Identifier' && seen.has(declarator.id.name))
                    , valued = parent.type === 'ForInStatement' || parent.type === 'ForOfStatement' || node.declarations.every((declarator) => declarator.init != null)
                    , fix    = again && valued && file.source.slice(node.start, node.start + 4) === 'var ' ? { start: node.start, end: node.start + 4, text: '' } : null;

                declarators: for(const declarator of node.declarations)
                    if(declarator.id.type === 'Identifier')
                        declare(declarator.id.name, declarator.id, fix);
            }

            if(true
                && node.type === 'CatchClause'
                && node.param != null
                && node.param.type === 'Identifier'
            )
                declare(node.param.name, node.param);

            pushing: for(const child of children(node).reverse())
                stack.push(child);
        } // :walking
    } // :nodes
}

/*
 * checkTrailingCommas
 * H-COMMA-1: no trailing comma in an array or object literal. JScript counts
 * `[1, 2,]` as three elements and refuses `{ a: 1, }`.
 */
function checkTrailingCommas(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'ArrayExpression' && node.type !== 'ObjectExpression')
            continue nodes;

        const close = file.byStart.get(node.end - 1);

        if(close == null || close < 1)
            continue nodes;

        const comma = file.tokens[close - 1];

        if(true
            && comma.type === 'punct'
            && comma.value === ','
            && (node.type === 'ObjectExpression' || node.elements[node.elements.length - 1] != null)
        )
            report(comma, "a trailing comma in " + (node.type === 'ArrayExpression' ? "an array" : "an object") + " literal", { start: comma.start, end: comma.end, text: '' });
    } // :nodes
}

/*
 * checkReserved
 * H-RESERVED-1: a reserved word as a property name is quoted.
 */
function checkReserved(file, report) {
    nodes: for(const node of file.nodes) {
        if(true
            && (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression')
            && !node.computed
            && node.property.type === 'Identifier'
            && RESERVED.has(node.property.name)
        ) {
            report(node.property, "`." + node.property.name + "`, which JScript refuses: write `['" + node.property.name + "']`");

            continue nodes;
        }

        if(true
            && node.type === 'ObjectProperty'
            && !node.computed
            && node.key.type === 'Identifier'
            && RESERVED.has(node.key.name)
        )
            report(node.key, "the key " + node.key.name + ", which JScript refuses unquoted: write `'" + node.key.name + "'`");
    } // :nodes
}

/*
 * checkQuirks
 * H-QUIRK-1: JScript's built-ins where they break the spec: `splice` without a
 * count, `parseInt` without a radix, `substr`, `split` by a regex, and the value
 * of `unshift`.
 */
function checkQuirks(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'CallExpression')
            continue nodes;

        const callee = node.callee
            , name   = callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' && !callee.computed ? callee.property.name : null
            , parent = file.parents.get(node);

        switch(name) {
            case 'splice': {
                if(node.arguments.length < 2)
                    report(node, "`splice` without a count, which removes nothing in JScript: pass the count");
            } break;

            case 'parseInt': {
                if(node.arguments.length < 2)
                    report(node, "`parseInt` without a radix, which reads \"08\" as 0 in JScript: pass the radix");
            } break;

            case 'substr': {
                if(callee.type === 'MemberExpression')
                    report(node, "`substr`, which ignores a negative start in JScript: use `slice`");
            } break;

            case 'split': {
                if(node.arguments.length && node.arguments[0].type === 'RegExpLiteral')
                    report(node, "`split` by a regex, which drops empty pieces and captures in JScript: split by a string, or scan");
            } break;

            case 'unshift': {
                if(parent.type !== 'ExpressionStatement')
                    report(node, "the value of `unshift`, which is undefined in JScript");
            } break;
        } // :nodes | switch name
    } // :nodes
}

/*
 * checkES3
 * H-ES3-1: ES3 syntax and ES3 built-ins only. The syntax is baseline's own
 * feature check under "use es3", which stops at the first form it refuses; the
 * built-ins are calls and globals by name.
 */
function checkES3(file, report) {
    try {
        parse(file.source, { use: { es3: true } });
    } catch(error) {
        const place = /\(line (\d+), column (\d+)\)/.exec(error.message) || [null, 1, 1];

        report({ line: Number(place[1]), column: Number(place[2]) }, "not ES3: " + error.message.replace(/ \(https?:[^)]*\)/, '').replace(/ \(line \d+, column \d+\)$/, ''));
    }

    const implementing = implementingSections(file);

    nodes: for(const node of file.nodes) {
        if(implementing.some(([from, to]) => node.line >= from && node.line < to))
            continue nodes;

        if(true
            && node.type === 'CallExpression'
            && node.callee.type === 'MemberExpression'
            && !node.callee.computed
            && LATER_METHODS.has(node.callee.property.name)
        ) {
            report(node.callee.property, "`" + node.callee.property.name + "` is not an ES3 built-in: write the loop");

            continue nodes;
        }

        if(true
            && node.type === 'MemberExpression'
            && !node.computed
            && node.object.type === 'Identifier'
            && !file.declared.has(node.object.name)
            && Object.prototype.hasOwnProperty.call(LATER_STATICS, node.object.name)
            && LATER_STATICS[node.object.name].has(node.property.name)
        ) {
            report(node, "`" + node.object.name + "." + node.property.name + "` is not an ES3 built-in");

            continue nodes;
        }

        if(true
            && node.type === 'Identifier'
            && LATER_GLOBALS.has(node.name)
            && !file.declared.has(node.name)
            && !isPropertyName(file, node)
        )
            report(node, "`" + node.name + "` is not an ES3 global");
    } // :nodes
}

/*
 * implementingSections
 * The lines of a file's Interpreter and Runtime sections, as `[from, to]`: the
 * code that implements the language, and may use the built-ins the runtime
 * installs. The rule about built-ins is for the compiler's code (STYLEGUIDE.md,
 * Built-ins). A section starts at its banner, `// 8. Interpreter` between two
 * rules of `=`, and ends at the next.
 */
function implementingSections(file) {
    const banners = [];

    comments: for(const comment of file.comments) {
        const match = /^ (\d+)\. (.+)$/.exec(comment.text);

        if(true
            && comment.kind === 'line'
            && match != null
            && /^ =+$/.test((file.lines[comment.line - 2] || '').trim().slice(2))
        )
            banners.push({ line: comment.line, name: match[2] });
    } // :comments

    return banners
        .map((banner, index) => [banner, (banners[index + 1] || { line: Infinity }).line])
        .filter(([banner]) => banner.name === 'Interpreter' || banner.name === 'Runtime')
        .map(([banner, to]) => [banner.line, to]);
}

// -- Phase 2: layout --

/*
 * spacing
 * Checks the gaps on either side of an operator token, when the token beside it
 * is on the same line: `before` and `after` are the spaces wanted (null for any
 * number of at least one, as alignment takes).
 */
function spacing(file, index, before, after, report, what) {
    const token = file.tokens[index]
        , prev  = file.tokens[index - 1]
        , next  = file.tokens[index + 1];

    if(prev != null && prev.endLine === token.line) {
        const gap = file.source.slice(prev.end, token.start);

        if(/^ *$/.test(gap) && (before === null ? gap.length < 1 : gap.length !== before))
            report(token, (before === 0 ? "no space" : "one space") + " before " + what, { start: prev.end, end: token.start, text: before === 0 ? '' : ' ' });
    }

    if(next != null && next.line === token.endLine) {
        const gap = file.source.slice(token.end, next.start);

        if(/^ *$/.test(gap) && gap.length !== after)
            report(token, (after === 0 ? "no space" : "one space") + " after " + what, { start: token.end, end: next.start, text: after === 0 ? '' : ' ' });
    }
}

/*
 * checkSpacing
 * L-SPACE-1: one space around binary, compound-assignment and ternary
 * operators; none after a unary one; one after `typeof`, `void` and `delete`.
 * Alignment may add spaces before an assignment's `=`.
 */
function checkSpacing(file, report) {
    nodes: for(const node of file.nodes) {
        switch(node.type) {
            case 'BinaryExpression':
            case 'LogicalExpression':
            case 'AssignmentExpression': {
                const index = operatorAfter(file, node.left.end, node.operator);

                if(index >= 0)
                    spacing(file, index, node.type === 'AssignmentExpression' ? null : 1, 1, report, "`" + node.operator + "`");
            } break;

            case 'VariableDeclarator': {
                const index = node.init != null ? operatorAfter(file, node.id.end, '=') : -1;

                if(index >= 0)
                    spacing(file, index, null, 1, report, "`=`");
            } break;

            case 'ConditionalExpression': {
                const question = operatorAfter(file, node.test.end, '?')
                    , colon    = operatorAfter(file, node.consequent.end, ':');

                if(question >= 0)
                    spacing(file, question, 1, 1, report, "`?`");

                if(colon >= 0)
                    spacing(file, colon, 1, 1, report, "`:`");
            } break;

            case 'UnaryExpression': {
                const index = file.byStart.get(node.start)
                    , token = file.tokens[index]
                    , next  = file.tokens[index + 1];

                if(false
                    || token == null
                    || next == null
                    || next.line !== token.endLine
                )
                    break;

                const gap  = file.source.slice(token.end, next.start)
                    , word = /^[a-z]/.test(node.operator)
                    , same = (node.operator === '-' || node.operator === '+') && file.source.charAt(next.start) === node.operator
                    , want = word || same ? 1 : 0;

                if(/^ *$/.test(gap) && gap.length !== want)
                    report(token, (want ? "one space" : "no space") + " after `" + node.operator + "`", { start: token.end, end: next.start, text: want ? ' ' : '' });
            } break;

            case 'UpdateExpression': {
                const gap = node.prefix ? file.source.slice(node.start + 2, node.argument.start) : file.source.slice(node.argument.end, node.end - 2);

                if(/^ +$/.test(gap))
                    report(node, "no space between `" + node.operator + "` and its operand", node.prefix ? { start: node.start + 2, end: node.argument.start, text: '' } : { start: node.argument.end, end: node.end - 2, text: '' });
            } break;

            case 'NewExpression': {
                const gap = file.source.slice(node.start + 3, node.callee.start);

                if(/^ *$/.test(gap) && gap.length !== 1)
                    report(node, "one space after `new`", { start: node.start + 3, end: node.callee.start, text: ' ' });
            } break;
        } // :nodes | switch node.type
    } // :nodes
}

/*
 * checkLiterals
 * L-LITERAL-1: `{ a: 1 }` padded, `[1, 2]` not, and `{}` and `[]` empty.
 */
function checkLiterals(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'ObjectExpression' && node.type !== 'ArrayExpression')
            continue nodes;

        const open  = file.byStart.get(node.start)
            , close = file.byStart.get(node.end - 1)
            , pad   = node.type === 'ObjectExpression' ? 1 : 0
            , what  = node.type === 'ObjectExpression' ? "an object literal" : "an array literal";

        if(open == null || close == null)
            continue nodes;

        const first = file.tokens[open + 1]
            , last  = file.tokens[close - 1];

        if(close === open + 1) {
            const gap = file.source.slice(file.tokens[open].end, file.tokens[close].start);

            if(/^[ \t]+$/.test(gap))
                report(node, "an empty " + what.replace(/^an? /, '') + " has nothing between its brackets", { start: file.tokens[open].end, end: file.tokens[close].start, text: '' });

            continue nodes;
        }

        if(first.line === file.tokens[open].endLine) {
            const gap = file.source.slice(file.tokens[open].end, first.start);

            if(/^ *$/.test(gap) && gap.length !== pad)
                report(node, (pad ? "one space" : "no space") + " inside the start of " + what, { start: file.tokens[open].end, end: first.start, text: pad ? ' ' : '' });
        }

        if(last.endLine === file.tokens[close].line) {
            const gap = file.source.slice(last.end, file.tokens[close].start);

            if(/^ *$/.test(gap) && gap.length !== pad)
                report(file.tokens[close], (pad ? "one space" : "no space") + " inside the end of " + what, { start: last.end, end: file.tokens[close].start, text: pad ? ' ' : '' });
        }
    } // :nodes
}

/*
 * checkStatements
 * L-STATEMENT-1: one statement a line. A case's `} break;` is one.
 */
function checkStatements(file, report) {
    lists: for(const { owner, body } of statementLists(file)) {
        statements: for(let index = 1; index < body.length; ++index) {
            const before    = body[index - 1]
                , statement = body[index];

            if(true
                && owner.type === 'SwitchCase'
                && before.type === 'BlockStatement'
                && CASE_JUMPS.has(statement.type)
            )
                continue statements;

            if(statement.line === endLine(file, before))
                report(statement, "a second statement on the line");
        } // :statements
    } // :lists
}

/*
 * checkBodies
 * L-BODY-1: the one-statement body of `if`, `else`, `while` or `for` on a line
 * of its own.
 */
function checkBodies(file, report) {
    nodes: for(const node of file.nodes) {
        const bodies = node.type === 'IfStatement'
            ? [node.consequent, node.alternate]
            : LOOP_TYPES.has(node.type) && node.type !== 'DoWhileStatement'
                ? [node.body]
                : [];

        bodies: for(const body of bodies) {
            if(false
                || body == null
                || body.type === 'BlockStatement'
                || body.type === 'IfStatement'
            )
                continue bodies;

            const index = file.byStart.get(body.start)
                , prev  = index != null ? file.tokens[index - 1] : null;

            if(prev == null || prev.endLine !== body.line)
                continue bodies;

            // The fix moves the body to the next line, four spaces past the line it was on.
            const indent = /^ */.exec(file.lines[body.line - 1])[0] + "    ";

            report(body, "the body of `" + (body === node.alternate ? "else" : textOf(file, node).match(/^\w+/)[0]) + "` on the line of its condition: put it on a line of its own", { start: prev.end, end: body.start, text: newline(file) + indent });
        } // :bodies
    } // :nodes
}

/*
 * blockKind
 * The kind of block a statement is, for L-BLANK-1: an `if` chain, a `while`
 * loop, a `for` loop or a group of declarations; null for any other.
 */
function blockKind(file, statement) {
    let node = statement;

    while(node.type === 'LabeledStatement')
        node = node.body;

    if(node.type === 'IfStatement')
        return 'if';

    if(node.type === 'WhileStatement' || node.type === 'DoWhileStatement')
        return 'while';

    if(FOR_TYPES.has(node.type))
        return 'for';

    if(node.type === 'VariableDeclaration' && (file.language !== 'es3' || node.kind === 'var'))
        return 'declaration';

    return null;
}

/*
 * checkBlankLines
 * L-BLANK-1: a blank line between blocks of different kinds, and before a
 * standalone `break` or `continue`.
 */
function checkBlankLines(file, report) {
    lists: for(const { owner, body } of statementLists(file)) {
        statements: for(let index = 1; index < body.length; ++index) {
            const before    = body[index - 1]
                , statement = body[index]
                , from      = endLine(file, before);

            if(statement.type === 'BreakStatement' || statement.type === 'ContinueStatement') {
                if(owner.type === 'SwitchCase' && before.type === 'BlockStatement')
                    continue statements;

                if(!blankBetween(file, from, statement.line))
                    report(statement, "no blank line before `" + (statement.type === 'BreakStatement' ? "break" : "continue") + "`", blankLine(file, from, statement.line));

                continue statements;
            }

            const kind = blockKind(file, statement)
                , last = blockKind(file, before);

            if(true
                && kind != null
                && last != null
                && kind !== last
                && !blankBetween(file, from, statement.line)
            )
                report(statement, "no blank line between " + (last === 'if' ? "an `if`" : last === 'declaration' ? "declarations" : "a `" + last + "` loop") + " and " + (kind === 'if' ? "an `if`" : kind === 'declaration' ? "declarations" : "a `" + kind + "` loop"), blankLine(file, from, statement.line));
        } // :statements
    } // :lists
}

/*
 * blankLine
 * The fix for a missing blank line: one after line `from`, so that the comments
 * above the statement on line `to` stay with it. None when the two share a line.
 */
function blankLine(file, from, to) {
    if(from >= to)
        return null;

    const at = file.lineStarts[from];

    return { start: at, end: at, text: newline(file) };
}

/*
 * newline
 * The file's line break: CR LF when its first line ends with one.
 */
function newline(file) {
    return /\r\n/.test(file.source.slice(0, file.lineStarts[1] || file.source.length)) ? "\r\n" : "\n";
}

/*
 * checkLabels
 * L-LABEL-1: `for` loops and standalone blocks are labeled, in snake_case, and
 * `break` and `continue` name their label. A `break` out of a switch needs none,
 * and neither does a jump to a custom statement's `do:` loop, which has no label
 * the caller could name.
 */
function checkLabels(file, report) {
    nodes: for(const node of file.nodes) {
        const parent = file.parents.get(node);

        if(FOR_TYPES.has(node.type) && parent.type !== 'LabeledStatement') {
            report(node, "a `for` loop without a label");

            continue nodes;
        }

        if(node.type === 'BlockStatement' && (parent.type === 'Program' || parent.type === 'BlockStatement' || parent.type === 'StaticBlock')) {
            report(node, "a block without a label");

            continue nodes;
        }

        if(node.type === 'LabeledStatement' && !SNAKE_CASE.test(node.label.name)) {
            report(node, "the label " + node.label.name + " is not snake_case");

            continue nodes;
        }

        if(node.type === 'ContinueStatement' && node.label == null) {
            if(!reachesDoLoop(file, node))
                report(node, "`continue` without its label");

            continue nodes;
        }

        if(false
            || node.type !== 'BreakStatement'
            || node.label != null
            || reachesDoLoop(file, node)
        )
            continue nodes;

        let target = parent;

        while(true
            && target != null
            && !LOOP_TYPES.has(target.type)
            && target.type !== 'SwitchStatement'
            && !FUNCTION_TYPES.has(target.type)
        )
            target = file.parents.get(target);

        if(target != null && LOOP_TYPES.has(target.type))
            report(node, "`break` without the label of the loop it leaves");
    } // :nodes
}

/*
 * reachesDoLoop
 * Whether a `break` or `continue` without a label goes to a custom statement's
 * `do:` loop: the nearest loop, switch (for a `break`) or use around it is a use of
 * a statement whose interface labels its loop `do:` (proposals/statements.md).
 */
function reachesDoLoop(file, node) {
    let target = file.parents.get(node);

    while(true
        && target != null
        && !LOOP_TYPES.has(target.type)
        && !(node.type === 'BreakStatement' && target.type === 'SwitchStatement')
        && target.type !== 'CustomStatement'
        && !FUNCTION_TYPES.has(target.type)
    )
        target = file.parents.get(target);

    return target != null && target.type === 'CustomStatement' && target.face != null && Boolean(target.face.doLoop);
}

/*
 * checkDeclarations
 * L-VAR-1: a `var` that gives a value may stand where it first gives it, with
 * the bare names declared beside it; one that gives none goes at the top of its
 * function, or in a `for` header. Several in the comma-first form: each name with
 * a value on a line of its own, and the names without values after them, which
 * may share the last line. The file's own top level, or its wrapper's, keeps its
 * declarations with the code they serve.
 */
function checkDeclarations(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'VariableDeclaration' || node.kind !== 'var')
            continue nodes;

        const parent = file.parents.get(node);

        if(FOR_TYPES.has(parent.type))
            continue nodes;

        const list   = parent.type === 'Program' || isFunctionBody(file, parent) ? parent : null
            , valued = node.declarations.some((declarator) => declarator.init != null);

        if(!valued && (list == null || (!isTopLevel(file, list) && !list.body.slice(0, list.body.indexOf(node)).every(isPrologue))))
            report(node, "a `var` without a value away from the top of its function: declare it there, or give it its value here");

        declarators: for(let index = 1; index < node.declarations.length; ++index) {
            const declarator = node.declarations[index]
                , before     = node.declarations[index - 1]
                , comma      = file.byStart.get(declarator.start) - 1
                , ownLine    = firstOnLine(file, comma) && file.tokens[comma].line === declarator.line;

            if(declarator.init != null && before.init == null) {
                report(declarator, "a name with a value after one without: the names with values come first");

                break declarators;
            }

            if(!ownLine && (declarator.init != null || before.init != null)) {
                report(declarator, "several declarations: each name with a value on a line of its own, comma first");

                break declarators;
            }
        } // :declarators
    } // :nodes
}

/*
 * isPrologue
 * Whether a statement may come before a function's declarations: another
 * declaration, or a directive.
 */
function isPrologue(statement) {
    return statement.type === 'VariableDeclaration' || (statement.type === 'ExpressionStatement' && statement.expression.type === 'StringLiteral');
}

/*
 * checkCases
 * L-SWITCH-1: each `case` body in braces, closed by `} break;`. A body that ends
 * with a jump needs no `break`, and neither does one that falls through to the
 * next case on purpose, with a comment that says so (`/* falls through *\/`).
 */
function checkCases(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'SwitchCase' || node.consequent.length === 0)
            continue nodes;

        const [block, jump, ...rest] = node.consequent
            , last                   = block.type === 'BlockStatement' ? block.body[block.body.length - 1] : null
            , ends                   = last != null && /^(Return|Throw|Continue|Break)Statement$/.test(last.type);

        if(block.type !== 'BlockStatement' || rest.length) {
            report(node, "a case body in braces, closed by `} break;`");

            continue nodes;
        }

        if(jump == null) {
            const cases = file.parents.get(node).cases
                , after = cases[cases.indexOf(node) + 1]
                , falls = after != null && file.comments.some((comment) => comment.start >= block.end && comment.end <= after.start && /falls? through/i.test(comment.text));

            if(!ends && !falls)
                report(block, "a case body in braces, closed by `} break;`");

            continue nodes;
        }

        if(!CASE_JUMPS.has(jump.type) || jump.line !== endLine(file, block))
            report(jump, "a case body in braces, closed by `} break;`");
    } // :nodes
}

/*
 * checkBraces
 * L-BRACES-1: the branches of an `if` chain braced alike, multi-line alike, and
 * a braced block of one statement, in an `if` chain or a case, without its
 * semicolon.
 */
function checkBraces(file, report) {
    nodes: for(const node of file.nodes) {
        if(true
            && node.type === 'SwitchCase'
            && node.consequent.length
            && node.consequent[0].type === 'BlockStatement'
        ) {
            semicolon(file, node.consequent[0], report);

            continue nodes;
        }

        if(node.type !== 'IfStatement' || file.parents.get(node).alternate === node)
            continue nodes;

        const branches = [];

        chain: for(let link = node; link != null; link = link.alternate) {
            branches.push(link.consequent);

            if(link.alternate != null && link.alternate.type !== 'IfStatement') {
                branches.push(link.alternate);

                break chain;
            }
        } // :chain

        const braced = branches.filter((branch) => branch.type === 'BlockStatement');

        if(braced.length && braced.length < branches.length) {
            report(node, "an `if` chain with some branches in braces and some not: brace them alike");

            continue nodes;
        }

        if(braced.some((branch) => branch.body.length > 1))
            blocks: for(const branch of braced)
                if(branch.body.length && branch.body[0].line === branch.line)
                    report(branch, "a branch on the line of its brace, where a sibling has several statements: put each on lines of its own");

        branches: for(const branch of braced)
            semicolon(file, branch, report);
    } // :nodes
}

/*
 * semicolon
 * Reports the semicolon of a braced block's only statement.
 */
function semicolon(file, block, report) {
    if(block.body.length !== 1 || !/^(Expression|Return|Throw|Break|Continue|Debugger)Statement$/.test(block.body[0].type))
        return;

    const statement = block.body[0];

    if(file.source.charAt(statement.end - 1) === ';')
        report(statement, "a braced block of one statement leaves off its semicolon", { start: statement.end - 1, end: statement.end, text: '' });
}

/*
 * operands
 * The operands of a chain of one logical operator, read through unparenthesized
 * links.
 */
function operands(file, node, operator, top) {
    if(false
        || node.type !== 'LogicalExpression'
        || node.operator !== operator
        || (!top && isParenthesized(file, node))
    )
        return [node];

    return operands(file, node.left, operator, false).concat(operands(file, node.right, operator, false));
}

/*
 * isParenthesized
 * Whether a node is written in parentheses of its own.
 */
function isParenthesized(file, node) {
    const index = file.byStart.get(node.start);

    return index != null && index > 0 && file.tokens[index - 1].value === '(' && file.source.slice(node.end).trimStart().charAt(0) === ')';
}

/*
 * checkChains
 * L-CHAIN-1: a condition of three or more `||` or `&&` operands in the broken
 * form: led by `false` or `true`, an operator leading each line.
 */
function checkChains(file, report) {
    nodes: for(const node of file.nodes) {
        const test = TESTED.has(node.type) ? node.test : null;

        if(false
            || test == null
            || test.type !== 'LogicalExpression'
            || test.operator === '??'
        )
            continue nodes;

        const list     = operands(file, test, test.operator, true)
            , identity = test.operator === '||' ? false : true;

        if(list.length < 3)
            continue nodes;

        const led   = list[0].type === 'BooleanLiteral' && list[0].value === identity
            , chain = chainOf(file, node, test.operator)
            , whole = chain != null && chain.marks.length === list.length - 1;

        // Broken: each operator of the chain leads its line.
        if(true
            && led
            && whole
            && chain.marks.every((mark) => firstOnLine(file, file.byStart.get(mark.start)))
        )
            continue nodes;

        report(test, list.length + " conditions joined by `" + test.operator + "`: the broken form, led by `" + identity + "`, with `" + test.operator + "` leading each line", whole ? brokenForm(file, chain, test.operator, led, identity) : null);
    } // :nodes
}

/*
 * chainOf
 * The parentheses around a statement's condition, and the operators of its
 * chain: the tokens of `operator` at the condition's own depth. Null when the
 * statement's `(` is not where it should be.
 */
function chainOf(file, statement, operator) {
    const keyword = statement.type === 'DoWhileStatement' ? tokenAfter(file, statement.body.end) : file.byStart.get(statement.start)
        , open    = keyword + 1
        , marks   = [];

    if(file.tokens[open] == null || file.tokens[open].value !== '(')
        return null;

    let depth = 0;

    tokens: for(let index = open; index < file.tokens.length; ++index) {
        const token = file.tokens[index];

        if(token.type !== 'punct')
            continue tokens;

        if(false
            || token.value === '('
            || token.value === '['
            || token.value === '{'
        )
            ++depth;
        else if(false
            || token.value === ')'
            || token.value === ']'
            || token.value === '}'
        )
            --depth;

        if(depth === 0)
            return { open: file.tokens[open], close: token, marks };

        if(depth === 1 && token.value === operator)
            marks.push(token);
    } // :tokens

    return null;
}

/*
 * brokenForm
 * The fix that writes a condition out in the broken form: `true && a` is `a`,
 * and `false || a` is `a`, so the value stays what it was. Each operand's text
 * is the source between the chain's operators, so its parentheses and comments
 * go with it.
 */
function brokenForm(file, chain, operator, led, identity) {
    const indent = /^ */.exec(file.lines[chain.open.line - 1])[0]
        , ends   = [chain.open.end].concat(chain.marks.map((mark) => mark.end))
        , starts = chain.marks.map((mark) => mark.start).concat([chain.close.start])
        , pieces = ends.map((end, index) => file.source.slice(end, starts[index]).trim()).slice(led ? 1 : 0)
        , breaks = newline(file);

    return { start: chain.open.end, end: chain.close.start, text: identity + breaks + pieces.map((piece) => indent + "    " + operator + " " + piece).join(breaks) + breaks + indent };
}

/*
 * checkTernaries
 * L-TERNARY-1: a ternary that breaks leads its lines with `?` and `:`.
 */
function checkTernaries(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'ConditionalExpression')
            continue nodes;

        marks: for(const index of [operatorAfter(file, node.test.end, '?'), operatorAfter(file, node.consequent.end, ':')]) {
            const next = file.tokens[index + 1];

            if(true
                && index >= 0
                && next != null
                && next.line > file.tokens[index].endLine
            )
                report(file.tokens[index], "`" + file.tokens[index].value + "` ends its line: a ternary that breaks leads its lines with `?` and `:`");
        } // :marks
    } // :nodes
}

/*
 * checkIndentation
 * L-INDENT-1: four spaces a level, and no tabs, on the lines that start with
 * code.
 */
function checkIndentation(file, report) {
    const starts = new Map();

    tokens: for(const token of file.tokens)
        if(!starts.has(token.line))
            starts.set(token.line, token);

    lines: for(let line = 1; line <= file.lines.length; ++line) {
        const text   = file.lines[line - 1]
            , indent = /^[ \t]*/.exec(text)[0]
            , token  = starts.get(line)
            , start  = file.lineStarts[line - 1];

        if(token == null || token.start !== start + indent.length)
            continue lines;

        if(indent.indexOf('\t') >= 0) {
            report({ line, column: 1 }, "a tab in the indentation: four spaces a level", { start, end: start + indent.length, text: indent.replace(/\t/g, '    ') });

            continue lines;
        }

        if(indent.length % 4 !== 0)
            report({ line, column: 1 }, "indented " + indent.length + " spaces: four a level");
    } // :lines
}

// -- Phase 3: comments and names --

/*
 * headerAnchor
 * The node whose first line a function's header comment sits above, or null for
 * a function that needs none: one passed to a call, returned, or inside an
 * expression.
 */
function headerAnchor(file, fn) {
    const parent = file.parents.get(fn);

    if(fn.type === 'FunctionDeclaration')
        return /^Export/.test(parent.type) ? parent : fn;

    if(fn.type === 'ClassMethod' || fn.type === 'ClassPrivateMethod')
        return fn;

    if(fn.type === 'ObjectMethod')
        return objectAnchored(file, parent) ? fn : null;

    if(parent.type === 'VariableDeclarator' && parent.init === fn) {
        const declaration = file.parents.get(parent);

        return declaration.declarations[0] === parent ? declaration : parent;
    }

    if(true
        && parent.type === 'AssignmentExpression'
        && parent.right === fn
        && file.parents.get(parent).type === 'ExpressionStatement'
    )
        return file.parents.get(parent);

    if(true
        && parent.type === 'ObjectProperty'
        && parent.value === fn
        && objectAnchored(file, file.parents.get(parent))
    )
        return parent;

    return null;
}

/*
 * objectAnchored
 * Whether an object literal is stored where its functions are named: the value
 * of a declaration or of an assignment statement.
 */
function objectAnchored(file, object) {
    const parent = file.parents.get(object);

    return object.type === 'ObjectExpression' && parent != null && ((parent.type === 'VariableDeclarator' && parent.init === object) || (parent.type === 'AssignmentExpression' && parent.right === object && file.parents.get(parent).type === 'ExpressionStatement'));
}

/*
 * headerOf
 * The comment that ends on the line above a node, if any.
 */
function headerOf(file, anchor) {
    const line = anchor.line;

    comments: for(const comment of file.comments)
        if(lineOf(file, comment.end - 1) === line - 1 && !file.tokenLines.has(line - 1))
            return comment;

    return null;
}

/*
 * checkHeaders
 * C-HEADER-1: every function longer than HEADER_LINES, brace to brace, has a
 * header comment. A shorter one may go by its name and body.
 */
function checkHeaders(file, report) {
    nodes: for(const node of file.nodes) {
        if(!FUNCTION_TYPES.has(node.type) || endLine(file, node.body) - lineOf(file, node.body.start) + 1 <= HEADER_LINES)
            continue nodes;

        const anchor = headerAnchor(file, node);

        if(anchor != null && headerOf(file, anchor) == null)
            report(anchor, "a function of more than " + HEADER_LINES + " lines without a header comment: say what it does, and what it takes and gives");
    } // :nodes
}

/*
 * checkJSDoc
 * C-JSDOC-1: JSDoc's own tags only, the ` - ` dashes of a block lined up, and no
 * `@returns` on a function that returns nothing (`/*:void*\/`).
 */
function checkJSDoc(file, report) {
    const documented = new Map();

    nodes: for(const node of file.nodes) {
        const anchor = FUNCTION_TYPES.has(node.type) ? headerAnchor(file, node) : null;

        if(anchor != null)
            documented.set(anchor.line, node);
    } // :nodes

    comments: for(const comment of file.comments) {
        if(comment.kind !== 'block' || comment.text.charAt(0) !== '*')
            continue comments;

        const lines   = comment.text.split(/\r\n|\n|\r/).map((line) => line.replace(/^\s*\* ?/, ''))
            , dashes  = []
            , fn      = documented.get(lineOf(file, comment.end - 1) + 1)
            , returns = lines.some((line) => /^@returns\b/.test(line));

        lines: for(const line of lines) {
            const tag = /^@(\w+)/.exec(line);

            if(tag == null)
                continue lines;

            if(!JSDOC_TAGS.has(tag[1]))
                report(comment, "@" + tag[1] + " is not one of the tags this guide uses (@param, @returns, @throws, @example, @file)");

            if(tag[1] !== 'param')
                continue lines;

            const dash = / - /.exec(line)
                , rest = line.replace(/^@param\s+(\{[^}]*\}\s+)?\S+/, '');

            if(dash != null)
                dashes.push(dash.index);
            else if(rest.trim() !== '')
                report(comment, "a parameter's description follows ` - `");
        } // :lines

        if(dashes.some((dash) => dash !== dashes[0]))
            report(comment, "the ` - ` dashes of a block line up", alignDashes(file, comment));

        if(true
            && returns
            && fn != null
            && returnType(file, fn) === 'void'
        )
            report(comment, "`@returns` on a function that returns nothing");
    } // :comments
}

/*
 * alignDashes
 * The fix that lines up a JSDoc block's ` - ` dashes: each @param line padded
 * before its dash to the column of the farthest one.
 */
function alignDashes(file, comment) {
    const body  = file.source.slice(comment.start, comment.end)
        , lines = body.split(/(\r\n|\n|\r)/)
        , marks = [];

    let offset = 0;

    lines: for(const line of lines) {
        const dash = / - /.exec(line);

        if(/^\s*\*\s*@param\b/.test(line) && dash != null)
            marks.push({ at: offset + dash.index, column: dash.index });

        offset += line.length;
    } // :lines

    const column = Math.max(...marks.map((mark) => mark.column))
        , pieces = [];

    let last = 0;

    marks: for(const mark of marks) {
        pieces.push(body.slice(last, mark.at), " ".repeat(column - mark.column));
        last = mark.at;
    } // :marks

    pieces.push(body.slice(last));

    return { start: comment.start, end: comment.end, text: pieces.join('') };
}

/*
 * returnType
 * A function's return annotation (`) /*:type*\/ {`), or null.
 */
function returnType(file, fn) {
    if(fn.body == null)
        return null;

    let found = null;

    comments: for(const comment of file.comments) {
        const after = fn.params.length ? fn.params[fn.params.length - 1].end : fn.start;

        if(true
            && comment.start > after
            && comment.end <= fn.body.start
            && comment.text.charAt(0) === ':'
        )
            found = comment.text.slice(1);
    } // :comments

    return found;
}

/*
 * checkTypes
 * C-TYPE-1: `/*:type*\/` annotations without spaces inside.
 */
function checkTypes(file, report) {
    comments: for(const comment of file.comments) {
        if(comment.kind !== 'block' || !/^\s*:\??[\w$.<>|[\]]+\s*$/.test(comment.text))
            continue comments;

        if(/\s/.test(comment.text))
            report(comment, "the annotation /*" + comment.text + "*/ has spaces inside: /*" + comment.text.trim() + "*/");
    } // :comments
}

/*
 * blankSaid
 * Whether a comment between two offsets says INTENTIONALLY LEFT BLANK.
 */
function blankSaid(file, from, to) {
    return file.comments.some((comment) => comment.start >= from && comment.end <= to && /INTENTIONALLY LEFT BLANK/.test(comment.text));
}

/*
 * checkBlanks
 * C-BLANK-1: an empty block, body or loop says `/* INTENTIONALLY LEFT BLANK *\/`.
 */
function checkBlanks(file, report) {
    nodes: for(const node of file.nodes) {
        if(true
            && node.type === 'BlockStatement'
            && node.body.length === 0
            && !blankSaid(file, node.start, node.end)
        ) {
            report(node, "an empty block that does not say /* INTENTIONALLY LEFT BLANK */", blankFix(file, node));

            continue nodes;
        }

        if(node.type !== 'EmptyStatement')
            continue nodes;

        const parent = file.parents.get(node);

        if(false
            || parent.type === 'Program'
            || parent.type === 'BlockStatement'
            || parent.type === 'SwitchCase'
        )
            continue nodes;

        const index = file.byStart.get(node.start);

        if(index == null || !blankSaid(file, file.tokens[index - 1].end, node.start))
            report(node, "an empty statement that does not say /* INTENTIONALLY LEFT BLANK */", { start: node.start, end: node.start, text: "/* INTENTIONALLY LEFT BLANK */" });
    } // :nodes
}

/*
 * blankFix
 * The fix for an empty block: the words inside it, after any comment that says
 * why, on a line of their own when the block spans lines.
 */
function blankFix(file, block) {
    const inside = file.comments.filter((comment) => comment.start > block.start && comment.end < block.end)
        , words  = "/* INTENTIONALLY LEFT BLANK */";

    if(endLine(file, block) === block.line)
        return inside.length ? null : { start: block.start + 1, end: block.end - 1, text: " " + words + " " };

    const indent = /^ */.exec(file.lines[block.line - 1])[0]
        , after  = inside.length ? inside[inside.length - 1].end : block.start + 1;

    if(inside.length && lineOf(file, inside[inside.length - 1].start) === block.line)
        return null;

    return { start: after, end: block.end - 1, text: newline(file) + indent + "    " + words + newline(file) + indent };
}

/*
 * blocksDeep
 * How many blocks a node is inside, within its function.
 */
function blocksDeep(file, node) {
    let depth  = 0
        , parent = file.parents.get(node);

    while(!isBoundary(parent)) {
        if((parent.type === 'BlockStatement' && !isFunctionBody(file, parent)) || parent.type === 'SwitchCase')
            ++depth;

        parent = file.parents.get(parent);
    }

    return depth;
}

/*
 * isNestedSwitch
 * Whether a switch is not at its function's own level.
 */
function isNestedSwitch(file, node) {
    const parent = file.parents.get(node);

    return !(parent.type === 'Program' || isFunctionBody(file, parent));
}

/*
 * crumbNeeded
 * Whether a labeled statement's or a switch's closing brace needs a breadcrumb:
 * a loop or case in it more than three blocks deep, a switch nested in it (or
 * itself nested), a switch of more than three cases, or more than sixty lines.
 */
function crumbNeeded(file, node) {
    if(endLine(file, node) - node.line + 1 > 60)
        return true;

    if(node.type === 'SwitchStatement' && (node.cases.length > 3 || isNestedSwitch(file, node)))
        return true;

    inside: for(const inner of descendants(file, node)) {
        if(FUNCTION_TYPES.has(inner.type))
            continue inside;

        if(inner.type === 'SwitchStatement' && (node.type !== 'SwitchStatement' || inner.cases.length > 3 || isNestedSwitch(file, inner)))
            return true;

        if((LOOP_TYPES.has(inner.type) || inner.type === 'SwitchCase') && blocksDeep(file, inner) > 3)
            return true;
    } // :inside

    return false;
}

/*
 * crumbPath
 * A breadcrumb's text: the labels and switches from the function's level down
 * to the node, as `:label | switch name`.
 */
function crumbPath(file, node) {
    const parts = [];

    let at = node;

    while(!isBoundary(at)) {
        if(at.type === 'LabeledStatement')
            parts.unshift(at.label.name);
        else if(at.type === 'SwitchStatement')
            parts.unshift("switch " + textOf(file, at.discriminant));
        else if(true
            && at.type === 'SwitchCase'
            && at !== node
            && file.parents.get(at) !== node
        )
            parts.unshift(at.test == null ? "default" : "case " + textOf(file, at.test));

        at = file.parents.get(at);
    }

    return ':' + parts.join(' | ');
}

/*
 * checkCrumbs
 * C-CRUMB-1: the closing-brace breadcrumb, where its conditions hold.
 */
function checkCrumbs(file, report) {
    nodes: for(const node of file.nodes) {
        if(node.type !== 'LabeledStatement' && node.type !== 'SwitchStatement')
            continue nodes;

        if(node.type === 'SwitchStatement' && file.parents.get(node).type === 'LabeledStatement')
            continue nodes;

        let body = node;

        while(body.type === 'LabeledStatement')
            body = body.body;

        // A loop whose body is not a block shares its closing brace with what is
        // inside it, which writes the breadcrumb.
        if(LOOP_TYPES.has(body.type) && body.body.type !== 'BlockStatement')
            continue nodes;

        if(file.source.charAt(node.end - 1) !== '}' || !crumbNeeded(file, body))
            continue nodes;

        const line  = endLine(file, node)
            , crumb = file.comments.find((comment) => comment.kind === 'line' && comment.start >= node.end && lineOf(file, comment.start) === line)
            , want  = crumbPath(file, node);

        // The fix writes the breadcrumb at the end of the brace's line, when nothing
        // but punctuation follows the brace there.
        const rest = file.source.slice(node.end, file.lineStarts[line] == null ? file.source.length : file.lineStarts[line]).replace(/[\r\n]+$/, '');

        if(crumb == null)
            report({ line, column: file.lines[line - 1].indexOf('}') + 1 }, "a closing brace without its breadcrumb: `// " + want + "`", /^[\s;),]*$/.test(rest) ? { start: node.end + rest.replace(/\s+$/, '').length, end: node.end + rest.length, text: " // " + want } : null);
        else if(crumb.text.trim() !== want)
            report(crumb, "the breadcrumb reads `//" + crumb.text + "`: `// " + want + "`", { start: crumb.start, end: crumb.end, text: "// " + want });
    } // :nodes
}

/*
 * checkCitations
 * C-CITE-1: a spec citation reads `// ECMA-262 §N Title`, or names the standard
 * it cites some other way (`// Console Standard §2.1 Logger`). A citation opens
 * its comment: a line that goes on from the one above it, or a comment after
 * code, is prose, where `§N` alone is enough.
 */
function checkCitations(file, report) {
    const folder   = file.name.split('/')[0]
        , standard = Object.prototype.hasOwnProperty.call(STANDARDS, folder) ? STANDARDS[folder] : 'ECMA-262';

    comments: for(const comment of file.comments) {
        const text    = comment.text.trim()
            , before  = file.lines[comment.line - 1].slice(0, comment.column - 1)
            , above   = (file.lines[comment.line - 2] || '').trim()
            , opening = before.trim() === '' && !(file.commentLines.has(comment.line - 1) && /^\/\//.test(above));

        if(comment.kind !== 'line' || !opening)
            continue comments;

        if(/^ECMA-262\b/.test(text) && !/^ECMA-262 §[\dA-Z]+(\.\d+)* \S/.test(text)) {
            report(comment, "a spec citation reads `// ECMA-262 §N Title`");

            continue comments;
        }

        // The fix names the standard the file's folder implements.
        if(/^§\d/.test(text))
            report(comment, "a spec citation reads `// ECMA-262 §N Title`, with the standard's name", { start: comment.start + 2 + comment.text.indexOf('§'), end: comment.start + 2 + comment.text.indexOf('§'), text: standard + " " });
    } // :comments
}

/*
 * isCharacterCode
 * Whether an expression is a character code: a charCodeAt or codePointAt call,
 * or a name that says so.
 */
function isCharacterCode(node) {
    if(true
        && node.type === 'CallExpression'
        && node.callee.type === 'MemberExpression'
        && !node.callee.computed
    )
        return node.callee.property.name === 'charCodeAt' || node.callee.property.name === 'codePointAt';

    const name = node.type === 'Identifier' ? node.name : node.type === 'MemberExpression' && !node.computed ? node.property.name : '';

    return /code|^ch$|^cp$/i.test(name);
}

/*
 * namedCharacter
 * A number's character comment as the guide writes it, for the message.
 */
function namedCharacter(value) {
    if(value === 39 /* "'" */)
        return "\"'\"";

    if(value >= 33 /* '!' */ && value <= 126 /* '~' */)
        return "'" + String.fromCharCode(value) + "'";

    return Object.prototype.hasOwnProperty.call(CHARACTER_NAMES, value) ? CHARACTER_NAMES[value] : null;
}

/*
 * checkCharacters
 * C-CHAR-1: a number compared with a character code, or taken from one, carries
 * a comment naming the character.
 */
function checkCharacters(file, report) {
    const numbers = [];

    nodes: for(const node of file.nodes) {
        if(node.type === 'BinaryExpression' && (COMPARISONS.has(node.operator) || node.operator === '-' || node.operator === '+')) {
            if(node.right.type === 'NumericLiteral' && isCharacterCode(node.left))
                numbers.push([node.right, node.operator]);
            else if(node.left.type === 'NumericLiteral' && isCharacterCode(node.right))
                numbers.push([node.left, node.operator]);
        }

        if(true
            && node.type === 'SwitchCase'
            && node.test != null
            && node.test.type === 'NumericLiteral'
            && isCharacterCode(file.parents.get(node).discriminant)
        )
            numbers.push([node.test, '===']);
    } // :nodes

    numbers: for(const [number, operator] of numbers) {
        const value = number.value;

        // Not characters: a limit, a surrogate, 0 as a bound (`cp < 0`, `code >= 0`),
        // and 1 taken away or added (the code point before or after).
        if(false
            || value < 0
            || value > 0x10FFFF
            || CODE_LIMITS.has(value)
            || (value >= 0xD800 && value <= 0xDFFF)
            || (value === 0 && /^[<>]=?$/.test(operator))
            || (value === 1 && (operator === '-' || operator === '+'))
        )
            continue numbers;

        const named = file.comments.some((comment) => comment.kind === 'block' && comment.start >= number.end && /^ *$/.test(file.source.slice(number.end, comment.start)) && /^ .+ $/.test(comment.text))
            , name  = namedCharacter(value);

        if(!named)
            report(number, "the character code " + textOf(file, number) + " without a comment naming it: /* " + (name || "<NAME>") + " */", name == null ? null : { start: number.end, end: number.end, text: " /* " + name + " */" });
    } // :numbers
}

/*
 * captureGroups
 * How many groups a regex pattern captures, and whether any is named.
 */
function captureGroups(pattern) {
    let count   = 0
        , named = false
        , inClass = false;

    characters: for(let index = 0; index < pattern.length; ++index) {
        const char = pattern.charAt(index);

        if(char === '\\') {
            ++index;

            continue characters;
        }

        if(inClass) {
            inClass = char !== ']';

            continue characters;
        }

        if(char === '[') {
            inClass = true;

            continue characters;
        }

        if(char !== '(')
            continue characters;

        if(pattern.charAt(index + 1) !== '?') {
            ++count
        } else if(true
            && pattern.charAt(index + 2) === '<'
            && pattern.charAt(index + 3) !== '='
            && pattern.charAt(index + 3) !== '!'
        ) {
            ++count;
            named = true;
        }
    } // :characters

    return { count, named };
}

/*
 * checkRegexCallbacks
 * C-REGEX-1: a `replace` callback takes every positional parameter: the match,
 * each group, then the offset and the string (`$$, $_`).
 */
function checkRegexCallbacks(file, report) {
    nodes: for(const node of file.nodes) {
        if(false
            || node.type !== 'CallExpression'
            || node.callee.type !== 'MemberExpression'
            || node.callee.computed
            || node.callee.property.name !== 'replace'
            || node.arguments.length !== 2
        )
            continue nodes;

        const [pattern, callback] = node.arguments;

        if(callback.type !== 'FunctionExpression' && callback.type !== 'ArrowFunctionExpression')
            continue nodes;

        let wanted
            , groups = { count: 0, named: false };

        if(pattern.type === 'RegExpLiteral') {
            groups = captureGroups(pattern.pattern);
            wanted = groups.count + 3 + (groups.named ? 1 : 0);
        } else if(pattern.type === 'StringLiteral') {
            wanted = 3
        } else {
            continue nodes
        }

        if(callback.params.length !== wanted)
            report(callback, "a replace callback of " + callback.params.length + " parameters: it takes every one, " + wanted + " here, through `$$, $_`", callbackFix(file, callback, groups, wanted));
    } // :nodes
}

/*
 * callbackFix
 * The fix that gives a replace callback the parameters it leaves out, named as
 * the guide names them: `$1` and on for the groups, `$$` for the offset, `$_`
 * for the string, and `$groups` for the named groups.
 */
function callbackFix(file, callback, groups, wanted) {
    const params = callback.params
        , names  = [];

    if(false
        || params.length === 0
        || params.length > wanted
        || params.some((param) => param.type !== 'Identifier')
    )
        return null;

    added: for(let index = params.length; index < wanted; ++index) {
        if(index <= groups.count)
            names.push('$' + index);
        else if(index === groups.count + 1)
            names.push('$$');
        else if(index === groups.count + 2)
            names.push('$_');
        else
            names.push('$groups');
    } // :added

    const last    = params[params.length - 1]
        , wrapped = file.source.charAt(callback.start) === '(' || callback.type === 'FunctionExpression';

    // An arrow's single parameter without parentheses gets them.
    if(!wrapped)
        return { start: callback.start, end: last.end, text: "(" + textOf(file, last) + ", " + names.join(', ') + ")" };

    return { start: last.end, end: last.end, text: ", " + names.join(', ') };
}

// -- Phase 4: the rules that need judgment, as warnings --

/*
 * checkQuotes
 * W-QUOTE-1: a thrown message in single quotes, or a symbol compared in double
 * quotes.
 */
function checkQuotes(file, report) {
    nodes: for(const node of file.nodes) {
        if(true
            && node.type === 'ThrowStatement'
            && node.argument != null
            && (node.argument.type === 'NewExpression' || node.argument.type === 'CallExpression')
        ) {
            const message = node.argument.arguments[0];

            if(true
                && message != null
                && message.type === 'StringLiteral'
                && file.source.charAt(message.start) === "'"
            )
                report(message, "a message in single quotes: messages take double quotes");

            continue nodes;
        }

        const pair = node.type === 'BinaryExpression' && COMPARISONS.has(node.operator)
            ? [node.left, node.right]
            : node.type === 'SwitchCase' && node.test != null
                ? [node.test]
                : [];

        sides: for(const side of pair)
            if(true
                && side.type === 'StringLiteral'
                && file.source.charAt(side.start) === '"'
                && /^[\w$-]+$/.test(side.value)
            )
                report(side, "the symbol \"" + side.value + "\" in double quotes: symbols take single quotes");
    } // :nodes
}

/*
 * checkNames
 * W-NAME-1: camelCase names, UPPERCASE constants; constructors and classes in
 * PascalCase.
 */
function checkNames(file, report) {
    nodes: for(const node of file.nodes) {
        const names = new Set();

        if(node.type === 'VariableDeclarator') {
            bindingNames(node.id, names)
        } else if((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id != null) {
            names.add(node.id.name)
        } else if(FUNCTION_TYPES.has(node.type)) {
            params: for(const param of node.params)
                bindingNames(param, names);
        } else {
            continue nodes
        }

        names: for(const name of names)
            if(true
                && !CAMEL_CASE.test(name)
                && !UPPER_CASE.test(name)
                && !SHORT_NAME.test(name)
                && !NAMESPACED.test(name)
                && !PASCAL_CASE.test(name)
            )
                report(node, "the name " + name + " is neither camelCase, UPPERCASE, nor a constructor's PascalCase");
    } // :nodes
}

// -- The rules --

// Each rule: its ID, phase, level, the guide's section, the languages it reads,
// and its check.
const RULES = [
    { id: 'H-UNDEFINED-1', phase: 1, level: 'error', section: 'Null & Undefined', languages: ['es3', 'esx'], check: checkUndefined }
    , { id: 'H-VTAB-1', phase: 1, level: 'error', section: 'String Escapes', languages: ['es3'], check: checkVerticalTab }
    , { id: 'H-FUNC-1', phase: 1, level: 'error', section: 'Function Declarations', languages: ['es3'], check: checkFunctions }
    , { id: 'H-VAR-1', phase: 1, level: 'error', section: 'Variable Declarations', languages: ['es3'], check: checkRedeclared }
    , { id: 'H-COMMA-1', phase: 1, level: 'error', section: 'Object & Array Literals', languages: ['es3'], check: checkTrailingCommas }
    , { id: 'H-RESERVED-1', phase: 1, level: 'error', section: 'Object & Array Literals', languages: ['es3'], check: checkReserved }
    , { id: 'H-QUIRK-1', phase: 1, level: 'error', section: 'Built-ins', languages: ['es3'], check: checkQuirks }
    , { id: 'H-ES3-1', phase: 1, level: 'error', section: 'Language Target, Built-ins', languages: ['es3'], check: checkES3 }
    , { id: 'L-SPACE-1', phase: 2, level: 'error', section: 'Operator Spacing', languages: ['es3', 'esx', 'node'], check: checkSpacing }
    , { id: 'L-LITERAL-1', phase: 2, level: 'error', section: 'Object & Array Literals', languages: ['es3', 'esx', 'node'], check: checkLiterals }
    , { id: 'L-STATEMENT-1', phase: 2, level: 'error', section: 'One Statement Per Line', languages: ['es3', 'esx', 'node'], check: checkStatements }
    , { id: 'L-BODY-1', phase: 2, level: 'error', section: 'One-liner Statement Bodies', languages: ['es3', 'esx', 'node'], check: checkBodies }
    , { id: 'L-BLANK-1', phase: 2, level: 'error', section: 'Block Separation, Labeled Blocks & Loops', languages: ['es3', 'esx', 'node'], check: checkBlankLines }
    , { id: 'L-LABEL-1', phase: 2, level: 'error', section: 'Labeled Blocks & Loops', languages: ['es3', 'esx', 'node'], check: checkLabels }
    , { id: 'L-VAR-1', phase: 2, level: 'error', section: 'Variable Declarations', languages: ['es3'], check: checkDeclarations }
    , { id: 'L-SWITCH-1', phase: 2, level: 'error', section: 'Case Structure', languages: ['es3', 'esx', 'node'], check: checkCases }
    , { id: 'L-BRACES-1', phase: 2, level: 'error', section: 'Sibling Block Consistency', languages: ['es3', 'esx', 'node'], check: checkBraces }
    , { id: 'L-CHAIN-1', phase: 2, level: 'error', section: 'Conditionals', languages: ['es3', 'esx', 'node'], check: checkChains }
    , { id: 'L-TERNARY-1', phase: 2, level: 'error', section: 'Ternaries', languages: ['es3', 'esx', 'node'], check: checkTernaries }
    , { id: 'L-INDENT-1', phase: 2, level: 'error', section: 'Indentation & Layout', languages: ['es3', 'esx', 'node'], check: checkIndentation }
    , { id: 'C-HEADER-1', phase: 3, level: 'error', section: 'Function Declarations', languages: ['es3', 'esx', 'node'], check: checkHeaders }
    , { id: 'C-JSDOC-1', phase: 3, level: 'error', section: 'Documentation Comments', languages: ['es3', 'esx', 'node'], check: checkJSDoc }
    , { id: 'C-TYPE-1', phase: 3, level: 'error', section: 'Type Annotation Comments', languages: ['es3', 'esx', 'node'], check: checkTypes }
    , { id: 'C-BLANK-1', phase: 3, level: 'error', section: 'Intentionally Blank Statements', languages: ['es3', 'esx', 'node'], check: checkBlanks }
    , { id: 'C-CRUMB-1', phase: 3, level: 'error', section: 'Closing Brace Breadcrumbs', languages: ['es3', 'esx', 'node'], check: checkCrumbs }
    , { id: 'C-CITE-1', phase: 3, level: 'error', section: 'Spec Citations', languages: ['es3', 'esx', 'node'], check: checkCitations }
    , { id: 'C-CHAR-1', phase: 3, level: 'error', section: 'Character Codes', languages: ['es3', 'esx', 'node'], check: checkCharacters }
    , { id: 'C-REGEX-1', phase: 3, level: 'error', section: 'Regex Callbacks', languages: ['es3', 'esx', 'node'], check: checkRegexCallbacks }
    , { id: 'W-QUOTE-1', phase: 4, level: 'warning', section: 'String Quote Convention', languages: ['es3', 'esx', 'node'], check: checkQuotes }
    , { id: 'W-NAME-1', phase: 4, level: 'warning', section: 'Naming Conventions', languages: ['es3', 'esx', 'node'], check: checkNames }
];

// The check's own rules, about exceptions.
const ALLOW_RULES = [
    { id: 'S-ALLOW-1', phase: 1, level: 'error', section: 'LINT.md, How it works', summary: "an exception gives its reason" }
    , { id: 'S-ALLOW-2', phase: 1, level: 'warning', section: 'LINT.md, How it works', summary: "an exception that excuses nothing" }
    , { id: 'S-PARSE-1', phase: 1, level: 'error', section: 'LINT.md, How it works', summary: "a file baseline cannot read" }
];

// -- Running --

/*
 * exceptionsOf
 * A file's exceptions: each `style: allow` comment, the rules it names, its
 * reason, and the lines it covers: its own, when it follows code there, or else
 * the next.
 */
function exceptionsOf(file) {
    const list = [];

    comments: for(const comment of file.comments) {
        const match = EXCEPTION.exec(comment.text);

        if(match == null)
            continue comments;

        const line = lineOf(file, comment.end - 1);

        list.push({ comment, rules: match[1].split(/\s*,\s*/), reason: match[2] != null ? match[2].trim() : '', lines: file.tokenLines.has(comment.line) ? [line] : [line + 1], used: false });
    } // :comments

    return list;
}

/*
 * checkFile
 * The findings of every rule that reads a file's language, with the exceptions
 * applied.
 */
function checkFile(file, rules) {
    const findings = [];

    if(file.error != null) {
        const place = /\(line (\d+), column (\d+)\)/.exec(file.error.message) || [null, 1, 1];

        return [{ file, rule: ALLOW_RULES[2], line: Number(place[1]), column: Number(place[2]), message: "baseline cannot read the file: " + file.error.message }];
    }

    rules: for(const rule of rules) {
        if(rule.languages.indexOf(file.language) < 0)
            continue rules;

        rule.check(file, (where, message, fix) => findings.push({ file, rule, line: where.line, column: where.column, message, fix }));
    } // :rules

    const exceptions = exceptionsOf(file);

    findings: for(const finding of findings) {
        const exception = exceptions.find((each) => each.rules.indexOf(finding.rule.id) >= 0 && each.lines.indexOf(finding.line) >= 0);

        if(exception != null) {
            finding.excepted = true;
            exception.used   = true;
        }
    } // :findings

    exceptions: for(const exception of exceptions) {
        if(exception.reason === '')
            findings.push({ file, rule: ALLOW_RULES[0], line: exception.comment.line, column: exception.comment.column, message: "an exception without its reason: `style: allow " + exception.rules.join(', ') + " (why)`" });

        if(!exception.used && rules.some((rule) => exception.rules.indexOf(rule.id) >= 0))
            findings.push({ file, rule: ALLOW_RULES[1], line: exception.comment.line, column: exception.comment.column, message: "an exception for " + exception.rules.join(', ') + " that excuses nothing" });
    } // :exceptions

    return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

/*
 * applyFixes
 * Makes a file's fixable edits, the last first, skipping any that overlaps one
 * already made, and writes the file back in place (so a hard link stays one).
 */
function applyFixes(file, findings) {
    const edits = findings.filter((finding) => finding.fix != null && !finding.excepted).map((finding) => finding.fix).sort((a, b) => b.start - a.start);

    let source = file.source
        , limit  = Infinity
        , made   = 0;

    edits: for(const edit of edits) {
        if(edit.end > limit)
            continue edits;

        source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
        limit  = edit.start;
        ++made;
    } // :edits

    if(made)
        fs.writeFileSync(file.path, source);

    return made;
}

/*
 * main
 * Reads the command line, checks the files, prints the findings and a count by
 * rule, and sets the exit code.
 */
function main(argv) {
    const options = { phase: CLEAN_PHASE, rule: null, list: false, fix: false, language: null, paths: [] };

    args: for(const arg of argv) {
        const value = arg.replace(/^--\w+=/, '');

        if(/^--phase=\d$/.test(arg))
            options.phase = Number(value);
        else if(/^--rule=/.test(arg))
            options.rule = value;
        else if(arg === '--list')
            options.list = true;
        else if(arg === '--fix')
            options.fix = true;
        else if(false
            || arg === '--es3'
            || arg === '--esx'
            || arg === '--node'
        )
            options.language = arg.slice(2);
        else
            options.paths.push(arg);
    } // :args

    if(options.list) {
        rules: for(const rule of RULES.concat(ALLOW_RULES))
            console.log(rule.id.padEnd(14) + " phase " + rule.phase + ", " + rule.level.padEnd(7) + " " + (rule.languages || ['all']).join('/').padEnd(13) + " " + rule.section);

        return 0;
    }

    const rules = RULES.filter((rule) => rule.phase <= options.phase && (options.rule == null || rule.id === options.rule))
        , counts = new Map()
        , files  = collect(options.paths, options.language);

    let errors   = 0
        , warnings = 0
        , fixed    = 0;

    files: for(const entry of files) {
        const file     = prepare(entry)
            , findings = checkFile(file, rules);

        if(options.fix)
            fixed += applyFixes(file, findings);

        findings: for(const finding of findings) {
            const count = counts.get(finding.rule.id) || { found: 0, excepted: 0 };

            counts.set(finding.rule.id, count);

            if(finding.excepted) {
                ++count.excepted;

                continue findings;
            }

            ++count.found;

            if(finding.rule.level === 'error')
                ++errors;
            else
                ++warnings;

            console.log(file.name + ":" + finding.line + ":" + finding.column + " " + finding.rule.id + " " + finding.message + " (" + finding.rule.section + ")");
        } // :findings
    } // :files

    console.log('');

    counted: for(const rule of RULES.concat(ALLOW_RULES)) {
        const count = counts.get(rule.id);

        if(count != null)
            console.log(rule.id.padEnd(14) + String(count.found).padStart(6) + (count.excepted ? "  (" + count.excepted + " excepted)" : ''));
    } // :counted

    console.log(errors + " error(s), " + warnings + " warning(s) in " + files.length + " files" + (options.fix ? "; " + fixed + " edit(s) made, so run it again to see what is left" : ''));

    return errors ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
