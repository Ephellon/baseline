// coverage.js
// Maps each built-in the runtime installs to the fixtures that run it.
//
// It builds an instrumented copy of baseline.js: tests/harness/coverage-probe.js
// first, then the build with a call to the probe at the start of every runtime
// function that becomes a built-in. The suite then runs through the copy
// (tests/run.js --coverage), and a built-in counts as run by a fixture in a mode
// only when that run passed and the program itself made the call: counting
// pauses while the compiler runs and while log() writes a line, and a call a
// control program makes as well is not counted. Data properties run no code;
// their values are compared with Node's instead.
//
// Usage: node tests/tools/coverage.js [options]
//   --write=FILE       write the list as Markdown (docs/COVERAGE.md by default)
//   --filter=TEXT      only fixtures whose path contains TEXT
//   --jobs=N           processes run at once (default: 4)
//   --timeout=SECONDS  per-process limit under cscript (default: 120)
//
// Exit code: 0 when every run passed, 1 otherwise.

'use strict';

const fs            = require('fs');
const os            = require('os');
const path          = require('path');
const crypto        = require('crypto');
const { spawn }     = require('child_process');
const load          = require('./load');

const ROOT     = path.resolve(__dirname, '..', '..');
const BUILD    = path.join(ROOT, 'baseline.js');
const PROBE    = path.join(ROOT, 'tests', 'harness', 'coverage-probe.js');
const WSH_HOST = path.join(ROOT, 'tests', 'harness', 'wsh-host.js');
const RUNNER   = path.join(ROOT, 'tests', 'run.js');

// A program every run contains: what it calls is the cost of loading, compiling
// and logging, not evidence for any fixture.
const CONTROL = "log(1, 'a', true, null, undefined, [1, [2]], { a: { b: 1 } });\n";

// The compiler's entry points (sections 4-7 and 10). Counting pauses inside
// them, so a built-in the compiler itself uses is not credited to the program.
const FRONT_END = ['baseline', 'parse', 'analyze', 'lowerProgram', 'printProgram', 'checkSupported', 'checkFlags', 'mergeFlags', 'readOptions'];

// Checks beyond the fixtures, named beside the built-ins they cover.
const CHECKS = {
    'String.prototype.normalize': '`normalize-check.js`: every code point in all four forms, and 200 000 random sequences'
    , '%CollectionIteratorPrototype%.next': '`host-check.js`: COM collections (a folder\'s files, a dictionary, a forward-only WMI query) in both modes, which Node has none of'
};

names: for(const name of ['cbrt', 'log2', 'log10', 'log1p', 'expm1', 'hypot', 'sinh', 'cosh', 'tanh', 'acosh', 'asinh', 'atanh', 'trunc', 'sign'])
    CHECKS['Math.' + name] = '`math-check.js`: the exact cases, and 200 000 random inputs within 3 ulps of Node';

/*
 * readOptions
 * Parses --name=value arguments into an object with defaults filled in.
 */
function readOptions(argv) {
    const options = { write: '', filter: '', jobs: '4', timeout: '120' };

    arguments_list: for(const argument of argv) {
        const match = /^--([a-z]+)(?:=(.*))?$/.exec(argument);

        if(!match || !(match[1] in options))
            throw new TypeError(`Unknown argument "${argument}"`);

        options[match[1]] = match[2] ?? path.join(ROOT, 'docs', 'COVERAGE.md');
    }

    return options;
}

/*
 * findSites
 * Every function whose body lies in the runtime section (section 9), as the
 * offset just inside its `{`, plus the two places the runtime defines built-in
 * properties: install() and runtime.defineAccessor(), and the compiler entry
 * points, whose bodies run inside COVERAGE_pause. `owners` keeps, for a
 * function written as install()'s value, the source of the object it goes on,
 * which names a prototype the probe cannot reach from a global.
 */
function findSites(source) {
    const start  = source.search(/\/\/ 9\. Runtime\n/);
    const end    = source.search(/\/\/ 10\. Orchestration\n/);
    const ast    = load().baseline.internals.parse(source, {});
    const sites  = [];
    const hooks  = [];
    const owners = {};
    const paused = {};

    if(start < 0 || end < start)
        throw new Error("The runtime section is not where coverage.js expects it");

    (function walk(node) {
        if(Array.isArray(node)) {
            node.forEach(walk);
            return;
        }

        if(false
            || node === null
            || typeof node !== 'object'
            || typeof node.type !== 'string'
        )
            return;

        if(true
            && (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression')
            && node.body.start > start
            && node.body.start < end
        )
            sites.push(node.body.start + 1);

        const entry = node.type === 'FunctionDeclaration' ? { name: node.id.name, fn: node }
            : node.type === 'VariableDeclarator' && node.init && node.init.type === 'FunctionExpression' ? { name: node.id.name, fn: node.init }
            : null;

        if(true
            && entry
            && FRONT_END.includes(entry.name)
            && (entry.fn.start < start || entry.fn.start > end)
        ) {
            if(paused[entry.name])
                throw new Error(`Two functions named ${entry.name} outside the runtime`);

            paused[entry.name] = true;
            hooks.push({ offset: entry.fn.body.start + 1, text: 'return COVERAGE_pause(function() {' });
            hooks.push({ offset: entry.fn.body.end - 1, text: '}, this, arguments);' });
        }

        if(true
            && node.type === 'CallExpression'
            && node.callee.name === 'install'
            && node.arguments.length === 3
            && node.arguments[2].type === 'FunctionExpression'
        )
            owners[node.arguments[2].body.start + 1] = source.slice(node.arguments[0].start, node.arguments[0].end);

        if(true
            && node.type === 'FunctionDeclaration'
            && node.id.name === 'install'
            && node.start > start
            && node.start < end
        ) {
            const [object, key, value] = node.params.map((param) => param.name);

            hooks.push({ offset: node.body.start + 1, text: `COVERAGE_install(${object}, ${key}, ${value}, 'value');` });
        }

        if(true
            && node.type === 'AssignmentExpression'
            && node.left.type === 'MemberExpression'
            && !node.left.computed
            && node.left.object.name === 'runtime'
            && node.left.property.name === 'defineAccessor'
        ) {
            const [object, key, get, set] = node.right.params.map((param) => param.name);

            hooks.push({ offset: node.right.body.start + 1, text: `COVERAGE_install(${object}, ${key}, ${get}, 'get'); COVERAGE_install(${object}, ${key}, ${set}, 'set');` });
        }

        keys: for(const key of Object.keys(node))
            if(key !== 'parent' && key !== 'scope')
                walk(node[key]);
    })(ast);

    if(hooks.length !== 2 + 2 * FRONT_END.length)
        throw new Error(`Expected install(), runtime.defineAccessor() and ${FRONT_END.join(', ')}; found ${hooks.length} hooks`);

    return { sites, hooks, owners };
}

/*
 * nameUnreached
 * Names an entry whose object the probe could not reach from a global by the
 * variable it is installed through, as the spec names such objects:
 * `WrapForValidIterator.prototype` and `AsyncIteratorPrototype` become
 * `%WrapForValidIteratorPrototype%` and `%AsyncIteratorPrototype%`.
 */
function nameUnreached(entry, plan) {
    const owner = entry.site >= 0 ? plan.owners[plan.sites[entry.site]] : null;

    if(false
        || !entry.name.startsWith('?')
        || !owner
        || !/^[\w$]+(?:\.prototype)?$/.test(owner)
    )
        return entry.name;

    return '%' + owner.replace(/\.prototype$/, 'Prototype') + '%' + entry.name.slice(1);
}

/*
 * instrument
 * The copy: the probe, then the build with each kept site's call and the two
 * hooks inserted, then the call that starts counting.
 */
function instrument(source, plan, keep) {
    const inserts = plan.hooks.slice();

    plan.sites.forEach((offset, site) => {
        if(keep(site))
            inserts.push({ offset, text: `COVERAGE_hit(${site}, arguments.callee);` });
    });

    inserts.sort((a, b) => b.offset - a.offset);

    let text = source;

    inserts: for(const insert of inserts)
        text = text.slice(0, insert.offset) + ' ' + insert.text + text.slice(insert.offset);

    return fs.readFileSync(PROBE, 'utf8') + '\n' + text + '\nCOVERAGE_loaded();\n';
}

/*
 * run
 * Spawns a process and resolves with its stdout and stderr.
 */
function run(command, args, env = process.env) {
    return new Promise((resolve) => {
        const child = spawn(command, args, { windowsHide: true, env });
        let   out   = '';

        child.stdout.on('data', (chunk) => out += chunk);
        child.stderr.on('data', (chunk) => out += chunk);
        child.on('close', () => resolve(out));
    });
}

/*
 * readTable
 * The probe's table of installed properties.
 */
function readTable(file) {
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
        const [number, site, kind, same, name, value] = line.split('\t');

        return { number: +number, site: +site, kind, same: +same, name, value: value || '' };
    });
}

/*
 * readHits
 * The entry numbers one run called, or an empty set when it called none.
 */
function readHits(file) {
    return new Set(fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map(Number) : []);
}

/*
 * runControl
 * Runs the control program through a copy in one mode, with the probe's
 * variables set; it must finish.
 */
async function runControl(copy, folder, mode, variables) {
    const control = path.join(folder, 'control.esx.js');
    let   output;

    fs.writeFileSync(control, CONTROL);
    output = await run('cscript', ['//nologo', '//T:120', WSH_HOST, mode, copy, '-', control], { ...process.env, ...variables });

    if(!/^@@done$/m.test(output))
        throw new Error(`The control program failed through ${copy} (${mode}): ${output}`);
}

/*
 * groupOf
 * The object a built-in's name hangs off: `Array.prototype` for
 * `Array.prototype.at`, `(global)` for `Map`.
 */
function groupOf(name) {
    const match = /^(.*?)(?:\.[\w$]+|\[[^\]]+\])$/.exec(name);

    return match && match[1] ? match[1] : '(global)';
}

/*
 * cite
 * Up to four fixture names, built-in fixtures first, and how many more.
 */
function cite(fixtures) {
    const order  = (name) => name.startsWith('builtins/') ? 0 : name.startsWith('regressions/') ? 1 : 2;
    const sorted = [...fixtures].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    const shown  = sorted.slice(0, 4).join(', ');

    return sorted.length > 4 ? `${shown} +${sorted.length - 4} more` : shown;
}

// The intrinsics the probe names by Symbol.toStringTag or by variable, as
// script reaches them in Node. %AsyncFromSyncIteratorPrototype% is not listed:
// no script can reach it.
const INTRINSICS = {
    '%ArrayIteratorPrototype%': () => Object.getPrototypeOf([][Symbol.iterator]())
    , '%StringIteratorPrototype%': () => Object.getPrototypeOf(''[Symbol.iterator]())
    , '%MapIteratorPrototype%': () => Object.getPrototypeOf(new Map()[Symbol.iterator]())
    , '%SetIteratorPrototype%': () => Object.getPrototypeOf(new Set()[Symbol.iterator]())
    , '%IteratorHelperPrototype%': () => Object.getPrototypeOf([].values().map((x) => x))
    , '%WrapForValidIteratorPrototype%': () => Object.getPrototypeOf(Iterator.from({ next() { /* INTENTIONALLY LEFT BLANK */ } }))
    , '%RegExpStringIteratorPrototype%': () => Object.getPrototypeOf(/a/[Symbol.matchAll](''))
    , '%GeneratorPrototype%': () => Object.getPrototypeOf((function*() { /* INTENTIONALLY LEFT BLANK */ })())
    , '%AsyncGeneratorPrototype%': () => Object.getPrototypeOf((async function*() { /* INTENTIONALLY LEFT BLANK */ })())
    , '%AsyncIteratorPrototype%': () => Object.getPrototypeOf(Object.getPrototypeOf((async function*() { /* INTENTIONALLY LEFT BLANK */ })()))
};

/*
 * nodeValue
 * The property a name reads in Node, written as the probe writes a data
 * entry's value, or null when Node cannot reach it.
 */
function nodeValue(name) {
    const match = /^(%\w+%|[A-Za-z_$][\w$]*)((?:\.[\w$]+|\[Symbol\.\w+\])*)$/.exec(name);
    let   value;

    if(!match || (match[1].startsWith('%') ? !INTRINSICS[match[1]] : !(match[1] in globalThis)))
        return null;

    value = match[1].startsWith('%') ? INTRINSICS[match[1]]() : globalThis[match[1]];

    parts: for(const part of match[2].match(/\.[\w$]+|\[Symbol\.\w+\]/g) || []) {
        if(value == null)
            return null;

        value = part.startsWith('.') ? value[part.slice(1)] : value[Symbol[part.slice(8, -1)]];
    }

    if(typeof value === 'symbol')
        return 'symbol:' + encodeURIComponent(String(value.description));

    if(typeof value === 'string')
        return 'string:' + encodeURIComponent(value);

    if(typeof value === 'number')
        return 'number:' + (Object.is(value, -0) ? '-0' : String(value));

    return value === null || typeof value === 'object' || typeof value === 'function' ? typeof value : `${typeof value}:${value}`;
}

/*
 * shown
 * A value as the probe wrote it, for reading.
 */
function shown(value) {
    const [type, ...rest] = value.split(':');
    const text = decodeURIComponent(rest.join(':'));

    return type === 'string' ? JSON.stringify(text) : type === 'symbol' ? `Symbol(${text})` : rest.length ? text : `(${type})`;
}

/*
 * report
 * The Markdown list.
 */
function report(table, evidence, everyRun, stats) {
    const lines   = [];
    const named   = table.filter((entry) => ['value', 'get', 'set'].includes(entry.kind) && !/^\?|^\(hidden\)$/.test(entry.name));
    const same    = new Map(named.map((entry) => [entry.same, named.filter((other) => other.same === entry.same)]));
    // A prototype's `constructor` is its constructor again, already a row.
    const rows    = named.filter((entry) => !(/\.prototype\.constructor$/.test(entry.name) && same.get(entry.same).length > 1));
    const data    = table.filter((entry) => entry.kind === 'data' && !/^\?|^\(hidden\)$/.test(entry.name));
    const groups  = new Map();
    const label   = (entry) => entry.kind === 'value' ? `\`${entry.name}\`` : `\`${entry.name}\` (${entry.kind})`;
    const modes   = (entry) => (evidence.compiled[entry.number].size ? 1 : 0) + (evidence.eval[entry.number].size ? 1 : 0);
    const both    = rows.filter((entry) => modes(entry) === 2);
    const one     = rows.filter((entry) => modes(entry) === 1);
    const checked = rows.filter((entry) => modes(entry) === 0 && CHECKS[entry.name]);
    const missing = rows.filter((entry) => modes(entry) === 0 && !CHECKS[entry.name]);
    const values  = data.map((entry) => ({ entry, node: nodeValue(entry.name) }));

    entries: for(const entry of rows) {
        const group = groupOf(entry.name);

        if(!groups.has(group))
            groups.set(group, []);

        groups.get(group).push(entry);
    }

    lines.push(
        '# Built-in coverage'
        , ''
        , 'Generated by `node tests/tools/coverage.js --write`. Do not edit it by hand; run the tool again after changing the runtime or the fixtures.'
        , ''
        , 'Each row is a function or accessor the runtime installs on a built-in (`CONTRACT.md` §8). Its evidence is the fixtures that called it while their output matched the reference, compiled and under `baseline.eval` (`tests/run.js`). Calls made while the compiler runs or while the harness writes a line are not counted, since the program did not make them, and neither is any call a one-line control program makes. A row shows that the built-in ran inside a passing program, not that every case of it is right; where a check goes further, it is named.'
        , ''
        , `Build: \`baseline.js\` (SHA-1 \`${stats.hash}\`). Runs: ${stats.passed} of ${stats.runs} passed; only passing runs count.`
        , ''
        , '| | Built-ins |'
        , '|---|---|'
        , `| Installed functions and accessors | ${rows.length} |`
        , `| Run in both modes | ${both.length} |`
        , `| Run in one mode only | ${one.length} |`
        , `| Covered by a check only | ${checked.length} |`
        , `| Not run by any fixture | ${missing.length} |`
        , `| Data properties | ${data.length} |`
        , `| Data properties equal to Node's | ${values.filter((item) => item.node === item.entry.value).length} |`
        , `| Data properties that differ from Node's | ${values.filter((item) => item.node != null && item.node !== item.entry.value).length} |`
        , `| Data properties no script reaches in Node | ${values.filter((item) => item.node == null).length} |`
        , ''
    );

    lines.push('## Not run by any fixture', '');

    if(missing.length)
        entries: for(const entry of missing)
            lines.push(`- ${label(entry)}${everyRun.has(entry.number) ? ' (only by the control program)' : ''}`);
    else
        lines.push('None.');

    lines.push('');

    groups: for(const group of [...groups.keys()].sort((a, b) => (a.startsWith('%') - b.startsWith('%')) || a.localeCompare(b))) {
        lines.push(`## ${group === '(global)' ? 'Global functions and constructors' : '`' + group + '`'}`, '', '| Built-in | Compiled | Eval | Fixtures |', '|---|---|---|---|');

        entries: for(const entry of groups.get(group)) {
            const compiled  = evidence.compiled[entry.number];
            const evaluated = evidence.eval[entry.number];
            const fixtures  = new Set([...compiled, ...evaluated]);
            const others    = same.get(entry.same).filter((other) => other !== entry && rows.includes(other));
            const notes     = [fixtures.size ? cite(fixtures) : '**none**'];

            if(everyRun.has(entry.number))
                notes.push('the control program calls it too');

            if(others.length)
                notes.push('same function as ' + others.map((other) => '`' + other.name + '`').join(', '));

            if(CHECKS[entry.name])
                notes.push('also ' + CHECKS[entry.name]);

            lines.push(`| ${label(entry)} | ${compiled.size} | ${evaluated.size} | ${notes.join('; ')} |`);
        }

        lines.push('');
    }

    lines.push(
        '## Data properties'
        , ''
        , 'These run no code, so no call can be recorded. Instead, the value each holds once `baseline.js` has loaded under `cscript` is compared with the same property in Node. An object is compared by type only; its own members are rows above.'
        , ''
        , '| Property | Value | In Node |'
        , '|---|---|---|'
    );

    values: for(const { entry, node } of values)
        lines.push(`| \`${entry.name}\` | ${shown(entry.value)} | ${node == null ? 'not reachable from script' : node === entry.value ? 'the same' : '**differs:** ' + shown(node)} |`);

    lines.push('');

    return lines.join('\n');
}

/*
 * main
 * Builds the coverage table: instruments baseline.js twice (first to learn where
 * each built-in comes from, then at those sites only), runs the suite on the copy,
 * and prints the table, or writes docs/COVERAGE.md with --write.
 */
async function main() {
    const options = readOptions(process.argv.slice(2));
    const folder  = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-coverage-'));
    const source  = fs.readFileSync(BUILD, 'utf8');
    const plan    = findSites(source);
    const first   = path.join(folder, 'all-sites.js');
    const copy    = path.join(folder, 'baseline.js');
    const hits    = path.join(folder, 'hits');

    // First pass: every runtime function reports its site, so the table says
    // which sites built-ins come from; the second copy instruments only those.
    fs.writeFileSync(first, instrument(source, plan, () => true));
    await runControl(first, folder, 'check', { BL_COVERAGE_TABLE: path.join(folder, 'table-all.txt') });

    const table = readTable(path.join(folder, 'table-all.txt'));
    const used  = new Set(table.filter((entry) => entry.site >= 0).map((entry) => entry.site));

    entries: for(const entry of table)
        entry.name = nameUnreached(entry, plan);

    fs.writeFileSync(copy, instrument(source, plan, (site) => used.has(site)));
    fs.mkdirSync(hits);

    const everyRun = new Set();

    modes: for(const mode of ['compiled', 'eval']) {
        const file = path.join(folder, `control.${mode}.txt`);

        await runControl(copy, folder, mode, { BL_COVERAGE_FILE: file, BL_COVERAGE_TABLE: mode === 'compiled' ? path.join(folder, 'table.txt') : '' });
        readHits(file).forEach((number) => everyRun.add(number));
    }

    if(readTable(path.join(folder, 'table.txt')).length !== table.length)
        throw new Error("The two instrumented copies installed different built-ins");

    console.log(`${table.length} installed properties from ${used.size} runtime functions; running the suite through ${copy}`);

    const output  = await run(process.execPath, [RUNNER, `--baseline=${copy}`, `--coverage=${hits}`, `--jobs=${options.jobs}`, `--timeout=${options.timeout}`].concat(options.filter ? [`--filter=${options.filter}`] : []));
    const results = output.split(/\r?\n/).map((line) => /^(\S+)\s+(compiled|eval|check)\s+(\S+)/.exec(line)).filter(Boolean).map((match) => ({ fixture: match[1], mode: match[2], status: match[3] }));
    const evidence = { compiled: table.map(() => new Set()), eval: table.map(() => new Set()) };

    results: for(const result of results) {
        if(result.status !== 'PASS' || result.mode === 'check')
            continue results;

        numbers: for(const number of readHits(path.join(hits, `${result.fixture.replace(/\//g, '~')}.${result.mode}.txt`)))
            if(!everyRun.has(number) && number < table.length)
                evidence[result.mode][number].add(result.fixture);
    }

    const failed = results.filter((result) => result.status !== 'PASS' && result.status !== 'SKIP');

    results: for(const result of failed)
        console.log(`not counted: ${result.fixture} ${result.mode} ${result.status}`);

    entries: for(const entry of table.filter((entry) => entry.name.startsWith('?')))
        console.log(`unnamed: entry ${entry.number} (site ${entry.site}) ${entry.name}`);

    const markdown = report(table, evidence, everyRun, {
        hash: crypto.createHash('sha1').update(source).digest('hex').slice(0, 12)
        , runs: results.length
        , passed: results.filter((result) => result.status === 'PASS').length
    });

    if(options.write)
        fs.writeFileSync(options.write, markdown);

    console.log(markdown.split('\n').slice(0, 40).join('\n'));
    fs.rmSync(folder, { recursive: true, force: true });
    process.exitCode = failed.length ? 1 : 0;
}

main().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 2;
});
