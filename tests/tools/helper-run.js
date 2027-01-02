// helper-run.js
// Runs the fixtures of one helper folder's tests (crypto, encoding, domparser) under
// Node, whose own built-ins are the reference, and under xscript.bat, which loads the
// folder for them, and compares each run with the fixture's expected output. Each test
// folder's run.js calls it with the folder it tests. Where Node has no built-in of its
// own, the run.js names a module of the folder for Node to load first (`preload`), so
// Node runs that module natively, the reference for baseline compiling or interpreting
// it.
//
// Usage: node tests\FOLDER\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the helper folder first (xscript //C FOLDER), so xscript loads
//               FOLDER\dist; otherwise any FOLDER\dist is moved aside for the run
//   NAME        run only these fixtures (file names without .esx.js)
//
// expected\NAME.txt is the expected output; where cscript must differ, its run has its
// own expected\NAME.wsh.txt. A fixture marked "// @wsh-only" runs only under xscript:
// it checks what Node does not have, or has otherwise than the standards say. One
// marked "// @compiled-only" runs only with --compiled, since the interpreter would
// take minutes over it: the public keys' arithmetic.

'use strict';

const fs           = require('fs');
const path         = require('path');
const url          = require('url');
const childProcess = require('child_process');

const root = path.join(__dirname, '..', '..');

/*
 * run
 * Runs a command in a folder; resolves with everything it printed.
 */
function run(command, args, cwd, env) {
    return new Promise((resolve) => {
        const child  = childProcess.spawn(command, args, { cwd, env: Object.assign({}, process.env, env), windowsVerbatimArguments: command === 'cmd' })
            , output = [];

        const timer = setTimeout(() => child.kill(), 300000);

        child.stdout.on('data', (chunk) => output.push(chunk));
        child.stderr.on('data', (chunk) => output.push(chunk));
        child.on('error', (error) => output.push(Buffer.from('@@host-error ' + error.message + '\n')));
        child.on('close', () => {
            clearTimeout(timer);
            resolve(Buffer.concat(output).toString('utf8').replace(/\r\n/g, '\n'));
        });
    });
}

/*
 * compare
 * Records or checks one run; returns whether it matched.
 */
function compare(folder, record, name, host, output, file) {
    if(record) {
        fs.writeFileSync(file, output);
        console.log('recorded ' + name + ' (' + host + ')');

        return true;
    }

    const wanted = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null
        , actual = path.join(folder, 'actual')
        , saved  = name + '.' + host + '.txt';

    if(wanted === output) {
        fs.rmSync(path.join(actual, saved), { force: true });
        console.log('ok       ' + name + ' (' + host + ')');

        return true;
    }

    fs.mkdirSync(actual, { recursive: true });
    fs.writeFileSync(path.join(actual, saved), output);
    console.log('FAILED   ' + name + ' (' + host + '): output saved in actual\\' + saved);

    return false;
}

/*
 * runHelperTests
 * Runs the tests in `folder` (tests\NAME) of the helper folder `helper` (NAME), with
 * the command line's options; sets the exit code. `options.preload` names a module,
 * relative to the repository, that Node loads before each fixture.
 */
async function runHelperTests(folder, helper, options = {}) {
    const fixtures = path.join(folder, 'fixtures')
        , expected = path.join(folder, 'expected')
        , dist     = path.join(root, helper, 'dist')
        , aside    = path.join(root, helper, 'dist.aside')
        , switches = process.argv.slice(2)
        , record   = switches.includes('--record')
        , compiled = switches.includes('--compiled')
        , named    = switches.filter((option) => !option.startsWith('--'))
        , preload  = options.preload ? ['--import', url.pathToFileURL(path.join(root, options.preload)).href] : [];

    fs.mkdirSync(expected, { recursive: true });

    // The helper folder runs as source unless --compiled asks for its compiled copy.
    const hidden = !compiled && fs.existsSync(dist);

    if(hidden)
        fs.renameSync(dist, aside);

    let failures = 0;

    try {
        if(compiled)
            await run('cmd', ['/c', path.join(root, 'xscript.bat'), '//C', path.join(root, helper)], fixtures, {});

        files: for(const file of fs.readdirSync(fixtures).filter((entry) => entry.endsWith('.esx.js')).sort()) {
            const name   = file.slice(0, -'.esx.js'.length)
                , source = fs.readFileSync(path.join(fixtures, file), 'utf8')
                , full   = path.join(fixtures, file);

            if(named.length > 0 && !named.includes(name))
                continue files;

            const wshOnly      = /^\/\/ @wsh-only/m.test(source)
                , compiledOnly = /^\/\/ @compiled-only/m.test(source)
                , shared       = path.join(expected, name + '.txt')
                , own          = path.join(expected, name + '.wsh.txt');

            if(compiledOnly && !compiled) {
                console.log('skipped  ' + name + ' (compiled only)');

                continue files;
            }

            let nodeOutput = null;

            if(!wshOnly) {
                nodeOutput = await run(process.execPath, ['--no-warnings', ...preload, full], fixtures, {});

                if(!compare(folder, record, name, 'node', nodeOutput, shared))
                    ++failures;
            }

            const wshOutput = await run('cmd', ['/c', path.join(root, 'xscript.bat'), full], fixtures, { NO_COLOR: '1' });

            if(wshOnly) {
                if(!compare(folder, record, name, 'cscript', wshOutput, shared))
                    ++failures;
            } else if(record) {
                if(wshOutput === nodeOutput) {
                    if(fs.existsSync(own))
                        fs.unlinkSync(own);
                } else {
                    compare(folder, record, name, 'cscript', wshOutput, own)
                }
            } else if(!compare(folder, record, name, 'cscript', wshOutput, fs.existsSync(own) ? own : shared)) {
                ++failures
            }
        } // :files
    } finally {
        if(hidden)
            fs.renameSync(aside, dist);
    }

    console.log(failures === 0 ? 'all passed' : failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

module.exports = runHelperTests;
