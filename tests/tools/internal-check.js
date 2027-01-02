// internal-check.js
// Tries to reach baseline.InternalError, which CONTRACT.md §2 says is
// unreachable: compiles every snippet of parse-check.js, and every fixture,
// and fails if compiling throws anything but an input error (§3) or produces
// output that is not a valid Script, or that holds a lone surrogate (compile.js
// writes UTF-8). Each fixture's output with its header must also be recognized as
// precompiled, and stop being so when one character changes. And no function in
// baseline.js may be declared twice in one scope, where the second replaces the first.
//
// Usage: node tests/tools/internal-check.js

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');
const load = require('./load');

const { baseline } = load();

// A fixture's statement library is read as JScript would read it, through the loader.
baseline.loader = (file) => fs.readFileSync(file, 'utf8');

/*
 * snippets
 * The SNIPPETS array of parse-check.js, read from its source.
 */
function snippets() {
    const text  = fs.readFileSync(path.join(__dirname, 'parse-check.js'), 'utf8');
    const start = text.indexOf('const SNIPPETS = [');
    const end   = text.indexOf('\n];', start);

    return vm.runInNewContext(text.slice(start + 'const SNIPPETS = '.length, end + 2));
}

/*
 * fixtures
 * Every .esx.js file under tests/fixtures.
 */
function fixtures(folder) {
    const found = [];

    entries: for(const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        const full = path.join(folder, entry.name);

        if(entry.isDirectory())
            found.push(...fixtures(full));
        else if(entry.name.endsWith('.esx.js'))
            found.push(full);
    }

    return found;
}

const INPUT_ERRORS = ['SyntaxError', 'TypeError', 'UnsupportedError'];

let checked = 0, problems = 0;

/*
 * check
 * Compiles one input, from its file when it has one, so its libraries are found;
 * reports an internal error or unparsable output.
 */
function check(label, source, module, file) {
    let output;

    ++checked;

    try {
        output = String(baseline(source, { ban: ['headers'], use: module ? ['module'] : [], ...(file ? { path: file } : {}) }));
    } catch(error) {
        if(!INPUT_ERRORS.includes(error && error.name)) {
            ++problems;
            console.log(`INTERNAL  ${label}: ${error && error.name}: ${error && error.message}`);
        }

        return;
    }

    try {
        new vm.Script(output);
    } catch(error) {
        ++problems;
        console.log(`INVALID   ${label}: ${error.message}`);
    }

    // compile.js writes the output as UTF-8, which cannot hold a lone surrogate.
    if(!output.isWellFormed()) {
        ++problems;
        console.log(`UTF-16    ${label}: the output holds a lone surrogate, which a UTF-8 file cannot`);
    }
}

snippets: for(const snippet of snippets()) {
    if(snippet.startsWith('baseline:')) {
        const [, , ...rest] = snippet.split(':');

        check(JSON.stringify(rest.join(':')), rest.join(':'), false);
    } else if(snippet.startsWith('M:')) {
        check('M:' + JSON.stringify(snippet.slice(2)), snippet.slice(2), true)
    } else {
        check(JSON.stringify(snippet), snippet, false)
    }
}

/*
 * checkHeader
 * Compiles one input with its header; reports output that baseline() does not
 * recognize as its own, or still recognizes after one character of it changes.
 */
function checkHeader(label, source, module, file) {
    let output;

    try {
        output = String(baseline(source, { use: module ? ['module'] : [], ...(file ? { path: file } : {}) }));
    } catch(error) {
        return;
    }

    const start  = output.indexOf('*/ ') + 3
        , at     = start + Math.floor((output.length - start) / 2)
        , edited = output.slice(0, at) + (output.charAt(at) === ' ' ? '\t' : ' ') + output.slice(at + 1);

    if(baseline(output).precompiled !== true) {
        ++problems;
        console.log(`HEADER    ${label}: its own output is not recognized as precompiled`);
    }

    // Taken as source, the edited output may not parse: a throw also shows it was
    // not taken as precompiled, which returns before parsing.
    let recognized;

    try {
        recognized = baseline(edited).precompiled;
    } catch(error) {
        recognized = false;
    }

    if(recognized !== false) {
        ++problems;
        console.log(`HEADER    ${label}: output with one character changed is still taken as precompiled`);
    }
}

files: for(const file of fixtures(path.join(__dirname, '..', 'fixtures'))) {
    const source = fs.readFileSync(file, 'utf8')
        , module = /^\/\/ @module/m.test(source);

    check(path.basename(file), source, module, file);
    checkHeader(path.basename(file), source, module, file);
}

/*
 * checkDeclarations
 * baseline.js is one scope of thousands of functions, and a second function
 * declaration of a name silently replaces the first everywhere in its scope.
 * Reports any name declared twice in one function body or the program.
 */
function checkDeclarations(file) {
    const source = fs.readFileSync(file, 'utf8');

    function line(node) {
        return source.slice(0, node.start).split('\n').length;
    }

    /*
     * body
     * Reports each function declared twice in one list of statements.
     */
    function body(statements) {
        const seen = new Map();

        statements: for(const statement of statements) {
            if(statement.type !== 'FunctionDeclaration')
                continue statements;

            if(seen.has(statement.id.name)) {
                ++problems;
                console.log(`DUPLICATE ${path.basename(file)}: function ${statement.id.name} at lines ${seen.get(statement.id.name)} and ${line(statement)}`);
            } else {
                seen.set(statement.id.name, line(statement))
            }
        }
    }

    /*
     * walk
     * Walks a tree, checking the statements of each function's body for functions
     * declared twice.
     */
    function walk(node) {
        if(node == null || typeof node !== 'object')
            return;

        if(Array.isArray(node))
            return node.forEach(walk);

        if(true
            && /Function/.test(node.type)
            && node.body != null
            && Array.isArray(node.body.body)
        )
            body(node.body.body);

        keys: for(const key of Object.keys(node))
            if(true
                && key !== 'binding'
                && key !== 'scope'
                && key !== 'scopeAt'
                && node[key] != null
                && typeof node[key] === 'object'
            )
                walk(node[key]);
    }

    const tree = baseline.internals.parse(source, {});

    body(tree.program ? tree.program.body : tree.body);
    walk(tree);
}

checkDeclarations(path.join(__dirname, '..', '..', 'baseline.js'));

console.log(`${checked} compiled, ${problems} problems`);
process.exitCode = problems ? 1 : 0;
