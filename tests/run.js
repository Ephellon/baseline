// run.js
// Runs every fixture through a baseline build under JScript and compares the
// result with the reference run under Node.
//
// Usage: node tests/run.js [options]
//   --baseline=FILE    build to test (default: baseline.js beside this folder)
//   --preload=A;B      scripts loaded before the build, ';'-separated
//   --modes=LIST       compiled,eval (default: both)
//   --filter=TEXT      only fixtures whose path contains TEXT
//   --jobs=N           processes run at once (default: 4)
//   --timeout=SECONDS  per-process limit under cscript (default: 30)
//   --report=FILE      also write the results as a Markdown table
//   --coverage=DIR     for an instrumented build (tests/tools/coverage.js): each
//                      JScript run lists the built-ins it calls in a file in DIR
//   --format=NAME      compile with the outputFormat option: minify, beautify or
//                      typify (Script fixtures; a module compiles as importModule does)
//
// Fixture conventions (see tests/README.md):
//   NAME.esx.js        the program; it reports what it sees with log(...)
//   NAME.ref.js        optional standard-JS translation Node runs instead, for
//                      the additions, which no engine has (pipe, radix-36 literals)
//   // @expect-error NAME   first-line directive: compiling must throw NAME
//   // @compile-only        first-line directive: only check the output parses
//   // @module              first-line directive: run as a Module from its file,
//                           so relative imports resolve beside it
//   // @eval-only           first-line directive: run under baseline.eval only
//                           (it uses what compiled code refuses, CONTRACT.md §5)
//   // @compiled-only       first-line directive: run compiled only (it uses what
//                           baseline.eval refuses)
//   // @wrapped             first-line directive: the compiled run evaluates the
//                           output inside a function (wsh-host.js reads it)
//
// Exit code: 0 when every result is PASS or SKIP, 1 otherwise.

'use strict';

const fs            = require('fs');
const path          = require('path');
const { spawn }     = require('child_process');

const ROOT      = path.resolve(__dirname, '..');
const FIXTURES  = path.join(__dirname, 'fixtures');
const NODE_HOST = path.join(__dirname, 'harness', 'node-host.js');
const WSH_HOST  = path.join(__dirname, 'harness', 'wsh-host.js');

/*
 * readOptions
 * Parses --name=value arguments into an object with defaults filled in.
 */
function readOptions(argv) {
    const options = {
        baseline: path.join(ROOT, 'baseline.js')
        , preload: ''
        , modes: 'compiled,eval'
        , filter: ''
        , jobs: '4'
        , timeout: '30'
        , report: ''
        , coverage: ''
        , format: ''
    };

    for(const argument of argv) {
        const match = /^--([a-z]+)=(.*)$/.exec(argument);

        if(!match || !(match[1] in options))
            throw new TypeError(`Unknown argument "${argument}"`);

        options[match[1]] = match[2];
    }

    options.baseline = path.resolve(options.baseline);
    options.preload  = options.preload
        ? options.preload.split(';').map((file) => path.resolve(file)).join(';')
        : '-';
    options.modes    = options.modes.split(',');
    options.jobs     = Math.max(1, parseInt(options.jobs, 10));
    options.timeout  = Math.max(1, parseInt(options.timeout, 10));
    options.coverage = options.coverage ? path.resolve(options.coverage) : '';

    return options;
}

/*
 * findFixtures
 * Every *.esx.js under tests/fixtures, sorted, with its directives read from the
 * leading comment lines.
 */
function findFixtures(filter) {
    const found = [];

    (function walk(folder) {
        for(const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const full = path.join(folder, entry.name);

            if(entry.isDirectory())
                walk(full);
            else if(entry.name.endsWith('.esx.js'))
                found.push(full);
        }
    })(FIXTURES);

    return found
        .filter((file) => path.relative(FIXTURES, file).replace(/\\/g, '/').includes(filter))
        .sort()
        .map((file) => {
            const head      = fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(0, 5).join('\n');
            const expect    = /^\/\/ @expect-error (\w+)/m.exec(head);
            const reference = file.replace(/\.esx\.js$/, '.ref.js');

            return {
                file
                , name: path.relative(FIXTURES, file).replace(/\\/g, '/').replace(/\.esx\.js$/, '')
                , expectError: expect ? expect[1] : null
                , compileOnly: /^\/\/ @compile-only/m.test(head)
                , module: /^\/\/ @module/m.test(head)
                , evalOnly: /^\/\/ @eval-only/m.test(head)
                , compiledOnly: /^\/\/ @compiled-only/m.test(head)
                , reference: fs.existsSync(reference) ? reference : file
            };
        });
}

/*
 * run
 * Spawns a process and resolves with its stdout lines, killing it if it outlives
 * the limit (cscript's own //T limit normally fires first).
 */
function run(command, args, limitSeconds, env = process.env) {
    return new Promise((resolve) => {
        const child = spawn(command, args, { windowsHide: true, env });
        let   out   = '';
        let   timedOut = false;

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, (limitSeconds + 5) * 1000);

        child.stdout.on('data', (chunk) => out += chunk);
        child.stderr.on('data', (chunk) => out += chunk);
        child.on('close', () => {
            clearTimeout(timer);

            const lines = out.split(/\r?\n/).filter((line) => line.length > 0);

            if(timedOut || lines.some((line) => /Script execution time was exceeded/.test(line)))
                resolve(['@@timeout']);
            else
                resolve(lines);
        });
    });
}

/*
 * compare
 * Turns a reference run and a JScript run into one status.
 */
function compare(fixture, expected, actual) {
    const last = actual[actual.length - 1] || '';

    if(actual[0] === '@@no-eval')
        return { status: 'SKIP', detail: 'build has no baseline.eval' };

    if(actual[0] === '@@timeout')
        return { status: 'TIMEOUT', detail: '' };

    if(fixture.expectError) {
        const compileError = actual.find((line) => line.startsWith('@@compile-error '));

        if(compileError && compileError.startsWith('@@compile-error ' + fixture.expectError))
            return { status: 'PASS', detail: '' };

        return { status: 'FAIL', detail: compileError || `expected ${fixture.expectError}, compiled without error` };
    }

    if(last.startsWith('@@compile-error') || last.startsWith('@@parse-error'))
        return { status: last.startsWith('@@compile-error') ? 'COMPILE-ERROR' : 'INVALID-ES3', detail: last.replace(/^@@[a-z-]+ /, '') };

    if(fixture.compileOnly)
        return last === '@@done'
            ? { status: 'PASS', detail: '' }
            : { status: 'FAIL', detail: last };

    for(let index = 0; index < Math.max(expected.length, actual.length); ++index)
        if(expected[index] !== actual[index])
            return {
                status: 'FAIL'
                , detail: `line ${index + 1}: expected ${expected[index] ?? '(nothing)'}, got ${actual[index] ?? '(nothing)'}`
            };

    return { status: 'PASS', detail: '' };
}

/*
 * pool
 * Runs async tasks with at most `size` in flight, keeping results in order.
 */
async function pool(tasks, size) {
    const results = new Array(tasks.length);
    let   next    = 0;

    async function worker() {
        while(next < tasks.length) {
            const index = next++;

            results[index] = await tasks[index]();
        }
    }

    await Promise.all(Array.from({ length: Math.min(size, tasks.length) }, worker));

    return results;
}

async function main() {
    const options  = readOptions(process.argv.slice(2));
    const fixtures = findFixtures(options.filter);
    const tasks    = [];

    for(const fixture of fixtures) {
        // Compile-only and expected-error fixtures never run the program, so one check covers every mode;
        // an eval-only fixture uses what compiled code refuses, a compiled-only one
        // what baseline.eval refuses (CONTRACT.md §5).
        const modes = (fixture.compileOnly || fixture.expectError) ? ['check'] : fixture.evalOnly ? options.modes.filter((mode) => mode === 'eval') : fixture.compiledOnly ? options.modes.filter((mode) => mode === 'compiled') : options.modes;

        for(const mode of modes) {
            tasks.push(async () => {
                const wshMode  = mode;
                const expected = (fixture.compileOnly || fixture.expectError)
                    ? []
                    : await run(process.execPath, (fixture.module ? ['--experimental-vm-modules', '--no-warnings'] : []).concat([NODE_HOST, fixture.reference]), options.timeout);
                const env      = { ...process.env };

                if(options.coverage)
                    env.BL_COVERAGE_FILE = path.join(options.coverage, `${fixture.name.replace(/\//g, '~')}.${mode}.txt`);

                if(options.format)
                    env.BL_OUTPUT_FORMAT = options.format;
                const actual   = await run('cscript', ['//nologo', `//T:${options.timeout}`, WSH_HOST, wshMode, options.baseline, options.preload, fixture.file], options.timeout, env);
                const verdict  = (expected.length && expected[expected.length - 1] !== '@@done' && !expected[expected.length - 1].startsWith('@@uncaught'))
                    ? { status: 'REF-ERROR', detail: expected.join(' | ') }
                    : compare(fixture, expected, actual);

                // A wrong value can be a whole object graph; keep the detail to one readable line.
                if(verdict.detail.length > 200)
                    verdict.detail = verdict.detail.slice(0, 200) + ' ...';

                return { fixture: fixture.name, mode, ...verdict };
            });
        }
    }

    if(!tasks.length)
        throw new Error(`No fixtures match "${options.filter}"`);

    const results = await pool(tasks, options.jobs);
    const width   = Math.max(...results.map((result) => result.fixture.length));
    const counts  = {};

    for(const result of results) {
        counts[result.status] = (counts[result.status] || 0) + 1;
        console.log(`${result.fixture.padEnd(width)}  ${result.mode.padEnd(8)}  ${result.status.padEnd(13)}  ${result.detail}`);
    }

    console.log('\n' + Object.entries(counts).map(([status, count]) => `${status}: ${count}`).join('   '));

    if(options.report) {
        const rows = results.map((result) => `| ${result.fixture} | ${result.mode} | ${result.status} | ${result.detail.replace(/\|/g, '\\|')} |`);

        fs.writeFileSync(options.report, [
            `Build: \`${path.relative(ROOT, options.baseline)}\``
            , ''
            , '| Fixture | Mode | Result | Detail |'
            , '|---|---|---|---|'
            , ...rows
            , ''
        ].join('\n'));
    }

    process.exitCode = results.every((result) => result.status === 'PASS' || result.status === 'SKIP') ? 0 : 1;
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 2;
});
