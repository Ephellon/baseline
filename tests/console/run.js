// run.js
// Runs the console fixtures under Node (natively, as they use ESX, standard JavaScript,
// and none of baseline's additions) and under cscript through baseline (compiled), and
// compares each run with the fixture's expected output.
//
// Usage: node tests\console\run.js [--record] [--baseline=FOLDER] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --baseline  the baseline checkout to compile with and borrow test hosts from
//               (default: this repository)
//   NAME        run only these fixtures (file names without .esx.js)
//
// expected\NAME.txt is the expected output. Where the engines differ for reasons the
// console cannot change (source text of compiled functions, stack traces), the cscript
// run has its own expected\NAME.wsh.txt. A fixture marked "// @wsh-only" runs only
// under cscript.

'use strict';

const fs           = require('fs');
const path         = require('path');
const childProcess = require('child_process');

const folder   = __dirname;
const fixtures = path.join(folder, 'fixtures');
const expected = path.join(folder, 'expected');

const options = process.argv.slice(2);
const record  = options.includes('--record');
const named   = options.filter((option) => !option.startsWith('--'));
const chosen  = options.find((option) => option.startsWith('--baseline='));

const baseline = chosen
    ? path.resolve(chosen.slice('--baseline='.length))
    : path.join(__dirname, '..', '..');

const nodeHost = path.join(baseline, 'tests', 'harness', 'node-host.js');
const wshHost  = path.join(baseline, 'tests', 'harness', 'wsh-host.js');
const compiler = path.join(baseline, 'baseline.js');

/*
 * run
 * Runs a command and returns its standard output with line ends normalized.
 */
function run(command, args) {
    const result = childProcess.spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 300000 });

    if(result.error)
        return '@@host-error ' + result.error.message + '\n';

    return result.stdout.replace(/\r\n/g, '\n');
}

/*
 * compare
 * Records or checks one run; returns whether it matched.
 */
function compare(name, host, output, file) {
    if(record) {
        fs.writeFileSync(file, output);
        console.log('recorded ' + name + ' (' + host + ')');

        return true;
    }

    const wanted = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null
        , actual = path.join(folder, 'actual')
        , saved  = name + '.' + host + '.txt';

    if(wanted === output) {
        // An output saved by an earlier failing run no longer applies.
        fs.rmSync(path.join(actual, saved), { force: true });
        console.log('ok       ' + name + ' (' + host + ')');

        return true;
    }

    fs.mkdirSync(actual, { recursive: true });
    fs.writeFileSync(path.join(actual, saved), output);
    console.log('FAILED   ' + name + ' (' + host + '): output saved in actual\\' + saved);

    return false;
}

fs.mkdirSync(expected, { recursive: true });

let failures = 0;

for(const file of fs.readdirSync(fixtures).filter((entry) => entry.endsWith('.esx.js')).sort()) {
    const name   = file.slice(0, -'.esx.js'.length)
        , source = fs.readFileSync(path.join(fixtures, file), 'utf8')
        , full   = path.join(fixtures, file);

    if(!/^\/\/ @module/m.test(source))
        continue;

    if(named.length > 0 && !named.includes(name))
        continue;

    const wshOnly = /^\/\/ @wsh-only/m.test(source);
    const shared  = path.join(expected, name + '.txt');
    const own     = path.join(expected, name + '.wsh.txt');

    let nodeOutput = null;

    if(!wshOnly) {
        nodeOutput = run(process.execPath, ['--experimental-vm-modules', '--no-warnings', nodeHost, full]);

        if(!compare(name, 'node', nodeOutput, shared))
            ++failures;
    }

    const wshOutput = run('cscript', ['//nologo', '//T:300', wshHost, 'compiled', compiler, '-', full]);

    if(wshOnly) {
        if(!compare(name, 'cscript', wshOutput, shared))
            ++failures;
    } else if(record) {
        if(wshOutput === nodeOutput) {
            if(fs.existsSync(own))
                fs.unlinkSync(own);
        } else {
            compare(name, 'cscript', wshOutput, own);
        }
    } else if(!compare(name, 'cscript', wshOutput, fs.existsSync(own) ? own : shared)) {
        ++failures;
    }
}

console.log(failures === 0 ? 'all passed' : failures + ' failed');
process.exitCode = failures === 0 ? 0 : 1;
