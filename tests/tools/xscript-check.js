// xscript-check.js
// Runs xscript.bat as a person would, from another folder, and checks what it
// prints and its exit code: a script with arguments, cscript's own //T switch,
// compiling a folder with //C, running the compiled copy, the usage text, and
// run.js's report and exit code 1 for an error nothing caught, or a rejection
// nothing handled.
//
// Usage: node tests/tools/xscript-check.js

'use strict';

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const XSCRIPT = path.join(__dirname, '..', '..', 'xscript.bat');
const folder  = fs.mkdtempSync(path.join(os.tmpdir(), 'xscript-check-'));
const app     = path.join(folder, 'app');
let failures  = 0;

fs.mkdirSync(app);
fs.writeFileSync(path.join(app, 'main.js'), "const name = WScript.Arguments.length > 1 ? WScript.Arguments.Item(1) : 'world';\nWScript.Echo(`hello, ${name}`);\n");
fs.writeFileSync(path.join(folder, 'throws.js'), "throw new TypeError('on purpose');\n");
fs.writeFileSync(path.join(folder, 'timer.js'), "setTimeout(() => { throw new RangeError('later'); }, 0);\n");
fs.writeFileSync(path.join(folder, 'main.js'), "async function main() { await null; throw new Error('main failed'); }\nmain();\n");
fs.writeFileSync(path.join(folder, 'lost.js'), "const lost = Promise.reject(new TypeError('lost'));\n");
fs.writeFileSync(path.join(folder, 'handled.js'), "Promise.reject(new Error('x')).catch(() => WScript.Echo('handled'));\n");
fs.writeFileSync(path.join(folder, 'late.js'), "const p = Promise.reject(new Error('late'));\nsetTimeout(() => p.catch(() => WScript.Echo('too late')), 0);\n");
fs.writeFileSync(path.join(folder, 'awaits.js'), "await null;\nthrow new Error('after await');\n");

/*
 * check
 * Runs xscript with the arguments in the scratch folder and compares the last
 * line it wrote, to standard output or to standard error, and its exit code
 * with the expected ones.
 */
function check(label, args, expected, status = 0) {
    const run  = spawnSync('cmd', ['/c', XSCRIPT, ...args], { cwd: folder, encoding: 'utf8' });
    const last = (run.stdout + run.stderr).trim().split(/\r?\n/).pop();

    if(last !== expected || run.status !== status) {
        failures++;
        console.log(`FAIL  ${label}: expected "${expected}" (exit ${status}), got "${last}" (exit ${run.status})`);
    } else {
        console.log(`ok    ${label}`);
    }
}

check('runs a script with arguments', ['app\\main.js', 'Sam'], 'hello, Sam');
check("passes cscript's //T on", ['//T:30', 'app\\main.js'], 'hello, world');
check('compiles a folder with //C', ['//C', 'app'], 'compiled ' + path.join(app, 'main.js'));
check('runs the compiled copy', ['app\\dist\\main.js', 'Ada'], 'hello, Ada');
check('prints its usage', [], "cscript's own switches, such as //T:30 or //X, work too.", 1);
check('needs a target after //C', ['//C'], "cscript's own switches, such as //T:30 or //X, work too.", 1);
check('reports a thrown error, exit 1', ['throws.js'], 'Uncaught TypeError: on purpose', 1);
check("reports a timer's error, exit 1", ['timer.js'], 'Uncaught RangeError: later', 1);
check('reports a failed async main(), exit 1', ['main.js'], 'Uncaught (in promise) Error: main failed', 1);
check('reports a rejection nothing handled, exit 1', ['lost.js'], 'Uncaught (in promise) TypeError: lost', 1);
check('keeps quiet about a handled rejection', ['handled.js'], 'handled');
check('reports a rejection handled only by a later timer, exit 1', ['late.js'], 'Uncaught (in promise) Error: late', 1);
check('reports a top-level await that threw, exit 1', ['awaits.js'], 'Uncaught (in promise) Error: after await', 1);

fs.rmSync(folder, { recursive: true, force: true });
console.log(failures ? `${failures} failed` : 'all passed');
process.exitCode = failures ? 1 : 0;
