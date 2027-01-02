// all.js
// Runs every suite of the repository, one after another, the bible first: it mixes
// every part of baseline in one program, so a part that breaks another shows there
// before the suites of each part say where. A suite that fails prints its last lines,
// and the rest still run; the last lines list each suite with its exit code and time.
//
// Usage: node tests\all.js [NAME …]
//   NAME  run only the suites whose names start with it (`fixtures`, `crypto`, …)

'use strict';

const path         = require('path');
const childProcess = require('child_process');

const root    = path.join(__dirname, '..');
const cscript = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cscript.exe');

// Each suite: its name, and the command that runs it from the repository's folder.
const SUITES = [
    ['bible', 'node', ['tests/bible/run.js']]
    , ['fixtures, both modes', 'node', ['tests/run.js', '--jobs=6']]
    , ['fixtures, minify', 'node', ['tests/run.js', '--modes=compiled', '--format=minify', '--jobs=6']]
    , ['fixtures, beautify', 'node', ['tests/run.js', '--modes=compiled', '--format=beautify', '--jobs=6']]
    , ['fixtures, typify', 'node', ['tests/run.js', '--modes=compiled', '--format=typify', '--jobs=6']]
    , ['internal-check', 'node', ['tests/tools/internal-check.js']]
    , ['host-check', cscript, ['//nologo', 'tests/tools/host-check.js']]
    , ['case-check', 'node', ['tests/tools/case-check.js']]
    , ['bignum-check', 'node', ['tests/tools/bignum-check.js']]
    , ['curve-check', 'node', ['tests/tools/curve-check.js']]
    , ['rsa-check', 'node', ['tests/tools/rsa-check.js']]
    , ['roundtrip-check', 'node', ['tests/tools/roundtrip-check.js']]
    , ['parse-check', 'node', ['tests/tools/parse-check.js']]
    , ['xscript-check', 'node', ['tests/tools/xscript-check.js']]
    , ['debug-check', 'node', ['tests/tools/debug-check.js']]
    , ['console', 'node', ['tests/console/run.js']]
    , ['crypto', 'node', ['tests/crypto/run.js']]
    , ['crypto, compiled', 'node', ['tests/crypto/run.js', '--compiled']]
    , ['encoding', 'node', ['tests/encoding/run.js']]
    , ['domparser', 'node', ['tests/domparser/run.js']]
    , ['domparser, compiled', 'node', ['tests/domparser/run.js', '--compiled']]
    , ['fetch', 'node', ['tests/fetch/run.js']]
    , ['jsonl', 'node', ['tests/jsonl/run.js']]
    , ['jsonl, compiled', 'node', ['tests/jsonl/run.js', '--compiled']]
    , ['debugger', 'node', ['tests/debugger/run.js']]
    , ['markdown', 'node', ['tests/markdown/run.js']]
    , ['docs-check', 'node', ['tests/tools/docs-check.js']]
    , ['style-check', 'node', ['tests/tools/style-check.js']]
];

/*
 * runSuite
 * Runs one suite; resolves with its exit code, what it printed, and how many
 * seconds it took.
 */
function runSuite(command, args) {
    return new Promise((resolve) => {
        const started = Date.now()
            , child   = childProcess.spawn(command === 'node' ? process.execPath : command, args, { cwd: root })
            , output  = [];

        child.stdout.on('data', (chunk) => output.push(chunk));
        child.stderr.on('data', (chunk) => output.push(chunk));
        child.on('error', (error) => output.push(Buffer.from(error.message + '\n')));
        child.on('close', (code) => resolve({ exit: code ?? 1, text: Buffer.concat(output).toString('utf8'), seconds: Math.round((Date.now() - started) / 1000) }));
    });
}

/*
 * main
 * Runs the suites the command line names, or all of them; sets the exit code.
 */
async function main() {
    const named   = process.argv.slice(2)
        , chosen  = SUITES.filter(([name]) => named.length === 0 || named.some((prefix) => name.startsWith(prefix)))
        , results = [];

    suites: for(const [name, command, args] of chosen) {
        console.log('=== ' + name);

        const result = await runSuite(command, args);

        results.push([name, result]);

        if(result.exit !== 0)
            console.log(result.text.replace(/\r\n/g, '\n').trimEnd().split('\n').slice(-12).join('\n'));
    } // :suites

    console.log('');

    listing: for(const [name, result] of results)
        console.log((result.exit === 0 ? 'ok       ' : 'FAILED   ') + name + ': exit ' + result.exit + ', ' + result.seconds + ' s');

    const failures = results.filter(([, result]) => result.exit !== 0).length;

    console.log(failures === 0 ? 'all passed' : failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
