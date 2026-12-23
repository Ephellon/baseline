// internal-check.js
// Tries to reach baseline.InternalError, which CONTRACT.md §2 says is
// unreachable: compiles every snippet of parse-check.js, and every fixture,
// and fails if compiling throws anything but an input error (§3) or produces
// output that is not a valid Script.
//
// Usage: node tests/tools/internal-check.js

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');
const load = require('./load');

const { baseline } = load();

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

    for(const entry of fs.readdirSync(folder, { withFileTypes: true })) {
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
 * Compiles one input; reports an internal error or unparsable output.
 */
function check(label, source, module) {
    let output;

    ++checked;

    try {
        output = String(baseline(source, { ban: ['headers'], use: module ? ['module'] : [] }));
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
}

for(const snippet of snippets()) {
    if(snippet.startsWith('ESX:')) {
        const [, , ...rest] = snippet.split(':');

        check(JSON.stringify(rest.join(':')), rest.join(':'), false);
    } else if(snippet.startsWith('M:')) {
        check('M:' + JSON.stringify(snippet.slice(2)), snippet.slice(2), true);
    } else {
        check(JSON.stringify(snippet), snippet, false);
    }
}

for(const file of fixtures(path.join(__dirname, '..', 'fixtures'))) {
    const source = fs.readFileSync(file, 'utf8');

    check(path.basename(file), source, /^\/\/ @module/m.test(source));
}

console.log(`${checked} compiled, ${problems} problems`);
process.exitCode = problems ? 1 : 0;
