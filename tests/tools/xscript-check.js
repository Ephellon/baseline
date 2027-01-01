// xscript-check.js
// Runs xscript.bat as a person would, from another folder, and checks what it
// prints and its exit code:
// - running a script with arguments, compiling a folder with //C, running the
//   compiled copy, and //C //R, which compiles one file and runs the copy;
// - the switches: cscript's own //T, //B (no error shown, exit code 0, as
//   cscript), //H:WScript (this run under wscript.exe), //Logo and //NoLogo, //S
//   (saved switches, in a scratch APPDATA), //?, the refused //E, an unknown one,
//   and what //debugger refuses (a .wsf file, a compiled file, //C with it);
// - the exit code 1 and report for an error nothing caught, or a rejection
//   nothing handled;
// - //highlight and //highlight:lines, with colors and without, and from a copy
//   of xscript without the highlight folder;
// - //Cache: copies kept for a file and its imports, used again, made again for
//   a changed file, none for a file the compiler refuses, and what it refuses;
// - //Stats with //C, and without it; //repl, fed its entries on the standard
//   input (declarations kept between them, an unfinished entry going on, .es3,
//   .break, an error), and refusing a file;
// - that a program the script starts does not inherit XSCRIPT_OPTIONS, and that
//   run.js and compile.js, which call xscript.js, still work.
//
// Usage: node tests/tools/xscript-check.js

'use strict';

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT    = path.join(__dirname, '..', '..');
const XSCRIPT = path.join(ROOT, 'xscript.bat');
const folder  = fs.mkdtempSync(path.join(os.tmpdir(), 'xscript-check-'));
const app     = path.join(folder, 'app');
const appData = path.join(folder, 'appdata');
let failures  = 0;

fs.mkdirSync(app);
fs.mkdirSync(appData);
fs.writeFileSync(path.join(app, 'main.js'), "const name = WScript.Arguments.length > 1 ? WScript.Arguments.Item(1) : 'world';\nWScript.Echo(`hello, ${name}`);\n");
fs.writeFileSync(path.join(folder, 'throws.js'), "throw new TypeError('on purpose');\n");
fs.writeFileSync(path.join(folder, 'timer.js'), "setTimeout(() => { throw new RangeError('later'); }, 0);\n");
fs.writeFileSync(path.join(folder, 'main.js'), "async function main() { await null; throw new Error('main failed'); }\nmain();\n");
fs.writeFileSync(path.join(folder, 'lost.js'), "const lost = Promise.reject(new TypeError('lost'));\n");
fs.writeFileSync(path.join(folder, 'handled.js'), "Promise.reject(new Error('x')).catch(() => WScript.Echo('handled'));\n");
fs.writeFileSync(path.join(folder, 'late.js'), "const p = Promise.reject(new Error('late'));\nsetTimeout(() => p.catch(() => WScript.Echo('too late')), 0);\n");
fs.writeFileSync(path.join(folder, 'awaits.js'), "await null;\nthrow new Error('after await');\n");
// Writes, rather than prints, so that wscript shows no message box.
fs.writeFileSync(path.join(folder, 'host.js'), "const out = new ActiveXObject('Scripting.FileSystemObject').CreateTextFile(WScript.Arguments.Item(1), true);\nout.WriteLine(WScript.FullName.replace(/^.*\\\\/, '').toLowerCase());\nout.Close();\n");
fs.writeFileSync(path.join(folder, 'child.js'), "const run = new ActiveXObject('WScript.Shell').Exec('cmd /c echo [%XSCRIPT_OPTIONS%]');\nWScript.Echo(run.StdOut.ReadLine());\n");

const lines = (...text) => text.join('\n') + '\n';

// The error pointer: a syntax error on a tab-indented line, and one in an imported
// module, which shows that module's lines.
fs.writeFileSync(path.join(folder, 'pointer.js'), lines('// line 1', 'const a = 1;', 'const b = 2;', 'function f() {', '\tlet x = ;', '}', 'const c = 3;', 'const d = 4;', 'const e = 5;'));
fs.mkdirSync(path.join(folder, 'broken'));
fs.writeFileSync(path.join(folder, 'broken', 'bad.js'), lines('export const y = 1;', 'export const z = ;'));
fs.writeFileSync(path.join(folder, 'imports-bad.js'), lines('import { y } from "./broken/bad.js";', 'WScript.Echo(y);'));
fs.writeFileSync(path.join(folder, 'strings.js'), lines('const ok = 1;', 'const words = /[' + String.fromCharCode(92) + 'q{abc}]/v;'));

// //C following imports: app imports a module of another folder twice, by two
// spellings; that one imports a third, and import()s a fourth late. Each copy's
// imports start from its source, and a copy runs only while it is up to date.
fs.mkdirSync(path.join(folder, 'tree'));
fs.mkdirSync(path.join(folder, 'tree', 'app'));
fs.mkdirSync(path.join(folder, 'tree', 'lib'));
fs.writeFileSync(path.join(folder, 'tree', 'app', 'main.js'), lines(
    'import { util, where, later } from "../lib/util.js";',
    'import { util as again } from "../lib/./util.js";',
    'const slash = String.fromCharCode(92), name = "./unused.js";',
    'WScript.Echo(`${util}, ${where.toLowerCase().endsWith(slash + "lib" + slash + "util.js") ? "from its source" : where}, ${util === again ? "one module" : "two"}`);',
    'setTimeout(() => later().then((late) => WScript.Echo(`late: ${late.late}`)), 0);',
    'if(false) import(name);'));
fs.writeFileSync(path.join(folder, 'tree', 'lib', 'util.js'), lines(
    'import { deep } from "./deep.js";',
    'export const util = "util+" + deep;',
    'export const where = import.meta.url;',
    'export function later() { return import("./late.js"); }'));
fs.writeFileSync(path.join(folder, 'tree', 'lib', 'deep.js'), lines('export const deep = "deep";'));
fs.writeFileSync(path.join(folder, 'tree', 'lib', 'late.js'), lines('export const late = "late";'));

// //highlight: a small file, and a copy of xscript without the highlight folder.
fs.writeFileSync(path.join(folder, 'shine.js'), lines('// greet', 'const name = "Ada";', 'console.log(`hi ${name}`);'));
fs.mkdirSync(path.join(folder, 'bare'));

files: for(const file of ['xscript.bat', 'xscript.js', 'baseline.js'])
    fs.copyFileSync(path.join(ROOT, file), path.join(folder, 'bare', file));

// script: modules: a component package beside a module that imports it by a relative
// path, run interpreted and compiled into dist (where the path is rebased), and a
// named import, which is refused.
fs.writeFileSync(path.join(folder, 'pack.wsc'), lines(
    '<?xml version="1.0"?>',
    '<package>',
    '<component id="First"><public><method name="hello"/></public><script language="JScript"><![CDATA[ function hello(name) { return "hi, " + name; } ]]></script></component>',
    '<component id="Second"><public><property name="kind" get="getKind"/></public><script language="JScript"><![CDATA[ function getKind() { return "second"; } ]]></script></component>',
    '</package>'));
fs.writeFileSync(path.join(folder, 'component.js'), lines(
    'import First from "script:pack.wsc#First";',
    'import * as second from "script:./pack.wsc#Second";',
    'WScript.Echo(`${First.hello("Sam")}, ${second.default.kind}`);'));
fs.writeFileSync(path.join(folder, 'named.js'), lines('import { hello } from "script:pack.wsc";'));

// //C:wsc: a module offering a namespace as one component and its own exports as
// another, each kind of member (a function, an async one, one that waits on a timer,
// a value, a class, a name imported from a third file), used from plain JScript and
// from ESX; and what it refuses.
fs.mkdirSync(path.join(folder, 'parts'));
fs.writeFileSync(path.join(folder, 'parts', 'util.js'), lines('export const shared = (x) => `shared ${x}`;'));
fs.writeFileSync(path.join(folder, 'parts', 'greeter.js'), lines(
    'import { shared } from "./util.js";',
    'export function hello(name) { return `hi, ${name}`; }',
    'export async function later(x) { await null; return x * 2; }',
    "export const tick = () => new Promise((resolve) => setTimeout(() => resolve('timer ran'), 20));",
    "export const version = '1.0';",
    'export class Counter { constructor(start) { this.n = start; } next() { return ++this.n; } }',
    'export { shared };'));
fs.writeFileSync(path.join(folder, 'offer.js'), lines(
    'export * as Greeter from "./parts/greeter.js";',
    'export function ping() { return "pong"; }',
    'export const answer = 42;'));
fs.writeFileSync(path.join(folder, 'plain-user.js'), lines(
    'var dir = WScript.ScriptFullName.replace(/[^\\\\]*$/, "");',
    'var greeter = GetObject("script:" + dir + "dist\\\\offer.wsc#Greeter"), offer = GetObject("script:" + dir + "dist\\\\offer.wsc#offer");',
    'var counter = greeter.Counter(5);',
    'WScript.Echo([greeter.hello("Sam"), greeter.later(21), greeter.tick(), greeter.version, counter.next(), greeter.shared(1), offer.ping(), offer.answer].join(" | "));'));
fs.writeFileSync(path.join(folder, 'esx-user.js'), lines(
    'import Greeter from "script:dist/offer.wsc#Greeter";',
    'import Offer from "script:dist/offer.wsc#offer";',
    'WScript.Echo(`${Greeter.hello("Ada")} | ${Greeter.later(1)} | ${Offer.ping()}`);'));
fs.writeFileSync(path.join(folder, 'defaults.js'), lines('export default function () {}'));

// Windows Script Files: a job with an object, a resource, a src script and two written
// in the file sharing their globals; a legacy job before a marked one; marked and
// unmarked scripts in one job; a file without an XML declaration, whose script holds
// < and & outside CDATA; and what xscript refuses.

fs.mkdirSync(path.join(folder, 'lib'));
fs.writeFileSync(path.join(folder, 'lib', 'shout.js'), lines('function shout(text) {', '    return `${text.toUpperCase()}!`;', '}'));
fs.writeFileSync(path.join(folder, 'basic.wsf'), lines(
    '<?xml version="1.0"?>',
    '<job id="main">',
    '  <object id="dict" progid="Scripting.Dictionary"/>',
    '  <resource id="greeting">Hello &amp; welcome</resource>',
    '  <script language="JScript" src="lib/shout.js"/>',
    '  <script language="JScript"><![CDATA[',
    '    let count = 0;',
    '    const greet = (name) => `${getResource("greeting")}, ${shout(name)}`;',
    '  ]]></script>',
    '  <script language="JScript">',
    '    dict.Add("seen", ++count);',
    '    WScript.Echo(greet(WScript.Arguments.length > 1 ? WScript.Arguments.Item(1) : "world") + " (" + dict.Item("seen") + ", 1 &lt; 2)");',
    '  </script>',
    '</job>'));
fs.writeFileSync(path.join(folder, 'pair.wsf'), lines(
    '<?xml version="1.0"?>',
    '<package>',
    '  <job id="legacy"><script language="JScript"><![CDATA[ WScript.Echo("legacy job"); ]]></script></job>',
    '  <job id="modern"><script language="JScript" accent="esx"><![CDATA[ WScript.Echo(`modern job: ${[1, 2].map((n) => n * 2)}`); ]]></script></job>',
    '</package>'));
fs.writeFileSync(path.join(folder, 'mixed.wsf'), lines(
    '<?xml version="1.0"?>',
    '<job>',
    '  <script language="VBScript"><![CDATA[ WScript.Echo "unmarked VBScript" ]]></script>',
    '  <script language="JScript"><![CDATA[ WScript.Echo("unmarked JScript"); ]]></script>',
    '  <script language="JScript" accent="esx"><![CDATA[ WScript.Echo(`only the marked script`); ]]></script>',
    '</job>'));
fs.writeFileSync(path.join(folder, 'loose.wsf'), lines(
    '<job>',
    '<script language="JScript">',
    'var a = 1, b = 2;',
    'if(a < b && b > 0)',
    '    WScript.Echo("loose file: " + (a < b) + " & no CDATA");',
    '</script>',
    '</job>'));
fs.writeFileSync(path.join(folder, 'refused.wsf'), lines(
    '<?xml version="1.0"?>',
    '<package>',
    '  <job id="vbs"><script language="VBScript"><![CDATA[ WScript.Echo "VBScript" ]]></script></job>',
    '  <job id="ref"><reference object="Scripting.FileSystemObject"/><script language="JScript"><![CDATA[ WScript.Echo(1); ]]></script></job>',
    '  <job id="events"><object id="dict" progid="Scripting.Dictionary" events="true"/><script language="JScript"><![CDATA[ WScript.Echo(1); ]]></script></job>',
    '  <job id="classid"><object id="dict" classid="clsid:EE09B103-97E0-11CF-978F-00A02463E06F"/><script language="JScript"><![CDATA[ dict.Add("a", 1); WScript.Echo("by classid: " + dict.Count); ]]></script></job>',
    '  <job id="error">',
    '    <script language="JScript"><![CDATA[',
    '      let fine = 1;',
    '      let broken = ;',
    '    ]]></script>',
    '  </job>',
    '</package>'));

/*
 * run
 * Runs a command in the scratch folder, with the scratch APPDATA, and returns
 * its lines, standard output then standard error, and its exit code.
 */
function run(command, args, env = {}, input = '') {
    const environment = Object.assign({}, process.env, { APPDATA: appData }, env);

    names: for(const name of Object.keys(env))
        if(env[name] == null)
            delete environment[name];

    const result = spawnSync('cmd', ['/c', command, ...args], { cwd: folder, encoding: 'utf8', env: environment, timeout: 60000, input });

    return { lines: (result.stdout + result.stderr).trim().split(/\r?\n/), status: result.status, text: result.stdout + result.stderr };
}

/*
 * checkLines
 * Runs xscript with the arguments and compares everything it wrote, line for
 * line and space for space, with the expected lines. `command` and `env` are as
 * check's.
 */
function checkLines(label, args, expected, status, { command = XSCRIPT, env = {} } = {}) {
    const result = run(command, args, env);
    const got    = result.text.replace(/\r/g, '').replace(/\n+$/, '');

    if(got !== expected.join('\n') || result.status !== status) {
        failures++;
        console.log(`FAIL  ${label} (exit ${result.status}):\n${got}\n----- expected (exit ${status}):\n${expected.join('\n')}`);
    } else {
        console.log(`ok    ${label}`)
    }
}

/*
 * check
 * Runs xscript with the arguments and compares the last line it wrote, and its
 * exit code, with the expected ones. With `has`, the line may be anywhere; `env`
 * sets environment variables for the run (null removes one).
 */
function check(label, args, expected, status = 0, { command = XSCRIPT, has = false, env = {} } = {}) {
    const result = run(command, args, env);
    const got    = has ? (result.lines.includes(expected) ? expected : result.lines.join(' | ')) : result.lines[result.lines.length - 1];

    if(got !== expected || result.status !== status) {
        failures++;
        console.log(`FAIL  ${label}: expected "${expected}" (exit ${status}), got "${got}" (exit ${result.status})`);
    } else {
        console.log(`ok    ${label}`)
    }
}

/*
 * checkPattern
 * Runs xscript with the arguments and matches the last line it wrote (with
 * `any`, any line) against a pattern, and its exit code against the expected one.
 */
function checkPattern(label, args, pattern, status = 0, { any = false } = {}) {
    const result = run(XSCRIPT, args);
    const got    = any ? (result.lines.find((line) => pattern.test(line)) ?? result.lines.join(' | ')) : result.lines[result.lines.length - 1];

    if(!pattern.test(got) || result.status !== status) {
        failures++;
        console.log(`FAIL  ${label}: expected ${pattern} (exit ${status}), got "${got}" (exit ${result.status})`);
    } else {
        console.log(`ok    ${label}`)
    }
}

/*
 * checkRepl
 * Feeds //repl the lines of `input` without colors, and compares what it wrote
 * after its first line, which names the version, with the expected lines.
 */
function checkRepl(label, input, expected) {
    const result = run(XSCRIPT, ['//repl'], { NO_COLOR: '1', FORCE_COLOR: null }, input.join('\n') + '\n');
    const got    = result.text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').slice(1).join('\n');

    if(got !== expected.join('\n') || result.status !== 0) {
        failures++;
        console.log(`FAIL  ${label} (exit ${result.status}):\n${got}\n----- expected:\n${expected.join('\n')}`);
    } else {
        console.log(`ok    ${label}`)
    }
}

/*
 * checkThat
 * Checks something a run left behind, and says what it found when it fails.
 */
function checkThat(label, holds, found) {
    if(!holds) {
        failures++;
        console.log(`FAIL  ${label}: found ${found}`);
    } else {
        console.log(`ok    ${label}`)
    }
}

/*
 * checkFile
 * Checks the first line of a file a run wrote.
 */
function checkFile(label, file, expected) {
    const text = fs.existsSync(path.join(folder, file)) ? fs.readFileSync(path.join(folder, file), 'latin1').split(/\r?\n/)[0] : '(no file)';

    if(text !== expected) {
        failures++;
        console.log(`FAIL  ${label}: expected "${expected}", got "${text}"`);
    } else {
        console.log(`ok    ${label}`)
    }
}

const USAGE_END = '//E is refused: it would choose the engine for xscript itself.';

// The logograph as a window with colors shows it: each character but the spaces in
// the next color of the bright rainbow (red, yellow, green, cyan, blue, magenta).
const PAINTED = (() => {
    const rainbow = [91, 93, 92, 96, 94, 95];
    let next = 0;

    return [...'{ [base line] }'].map((character) => character === ' ' ? ' ' : `\x1b[${rainbow[next++ % rainbow.length]}m${character}`).join('') + '\x1b[0m';
})();

check('runs a script with arguments', ['app\\main.js', 'Sam'], 'hello, Sam');
check("passes cscript's //T on", ['//T:30', 'app\\main.js'], 'hello, world');
check('takes switches after the file, as cscript does', ['app\\main.js', '//T:30', 'Lee'], 'hello, Lee');
check('compiles a folder with //C', ['//C', 'app'], 'compiled ' + path.join(app, 'main.js'));
check('runs the compiled copy', ['app\\dist\\main.js', 'Ada'], 'hello, Ada');
check('compiles one file, then runs the copy, with //C //R', ['//C', '//R', 'app\\main.js', 'Kim'], 'hello, Kim');
check('refuses //C //R for a folder', ['//C', '//R', 'app'], `Uncaught Error: //C //R compiles one file, then runs it; ${app} is a folder`, 1);
checkPattern('says how compiling went with //C //Stats', ['//C', '//Stats', 'app\\main.js'], /^main\.js: \d+ B -> \d+(\.\d)? (B|KB), \d+ ms, \d+ tokens$/);
check('refuses //Stats without //C', ['//Stats', 'app\\main.js'], 'Uncaught Error: //Stats says how compiling went; add //C', 1);

// //C following imports, into each module's own dist folder.
const tree = path.join(folder, 'tree');

check('compiles the modules a file imports, in other folders too', ['//C', 'tree\\app\\main.js'], 'compiled ' + path.join(tree, 'lib', 'late.js'), 0, { has: true });
check('says what an import() of an expression leaves out', ['//C', 'tree\\app\\main.js'], 'note: main.js line 6: import() of an expression is not followed, so the module it loads is not compiled', 0, { has: true });
check('runs the copies, each importing from its source', ['tree\\app\\dist\\main.js'], 'util+deep, from its source, one module', 0, { has: true });
check('finds a late import() beside the module that makes it', ['tree\\app\\dist\\main.js'], 'late: late');

// A source newer than its copy runs instead of it, and so does the source of a copy
// that is not baseline()'s output any more.
fs.writeFileSync(path.join(tree, 'lib', 'deep.js'), lines('export const deep = "deep2";'));
fs.utimesSync(path.join(tree, 'lib', 'deep.js'), new Date(Date.now() + 60000), new Date(Date.now() + 60000));
fs.writeFileSync(path.join(tree, 'lib', 'dist', 'util.js'), fs.readFileSync(path.join(tree, 'lib', 'dist', 'util.js'), 'utf8').replace('"util+"', '"UTIL+"'));
check('runs a source in place of a stale or changed copy', ['tree\\app\\dist\\main.js'], 'util+deep2, from its source, one module', 0, { has: true });

// A source entry runs as it is, and its imports run from their up-to-date copies:
// here a copy left newer than its changed source.
check('compiles again', ['//C', 'tree\\app\\main.js'], 'compiled ' + path.join(tree, 'lib', 'deep.js'), 0, { has: true });
fs.writeFileSync(path.join(tree, 'lib', 'deep.js'), lines('export const deep = "deep3";'));
fs.utimesSync(path.join(tree, 'lib', 'deep.js'), new Date(Date.now() - 3600000), new Date(Date.now() - 3600000));
check('runs an up-to-date copy in place of its source', ['tree\\app\\main.js'], 'util+deep2, from its source, one module', 0, { has: true });

// //Cache: a run compiles the file and what it imports once, keeps the copies in
// XSCRIPT_CACHE (a scratch folder here), and runs them again while the files and
// baseline.js are as they were; a file the compiler refuses runs from its source.
const cache    = path.join(folder, 'cache')
    , cacheEnv = { env: { XSCRIPT_CACHE: cache } }
    , copies   = () => fs.existsSync(cache) ? fs.readdirSync(cache).filter((name) => /\.js$/i.test(name)).sort() : []
    , stamps   = () => copies().map((name) => fs.statSync(path.join(cache, name)).mtimeMs).join();

fs.mkdirSync(path.join(folder, 'cached'));
fs.writeFileSync(path.join(folder, 'cached', 'main.js'), lines(
    'import { twice } from "./twice.js";',
    'const slash = String.fromCharCode(92);',
    'WScript.Echo(`${twice(21)}, ${import.meta.url.toLowerCase().endsWith(slash + "cached" + slash + "main.js") ? "from its source" : import.meta.url}`);'));
fs.writeFileSync(path.join(folder, 'cached', 'twice.js'), lines('export const twice = (n) => n * 2;'));
fs.writeFileSync(path.join(folder, 'cached', 'awaits.js'), lines('const value = await Promise.resolve(4);', 'WScript.Echo(`awaited ${value}`);'));

check('runs a file as it is without //Cache', ['cached\\main.js'], '42, from its source', 0, cacheEnv);
checkThat('keeps no copy without //Cache', !fs.existsSync(cache), 'the cache folder was made');
check('runs a file compiled with //Cache', ['//Cache', 'cached\\main.js'], '42, from its source', 0, cacheEnv);

const kept = copies(), keptStamps = stamps();

checkThat('keeps a copy of the file and of what it imports', kept.length === 2 && kept[0].startsWith('main.js.') && kept[1].startsWith('twice.js.'), kept.join(', '));
check('runs the kept copies again, the switch in any case', ['//cache', 'cached\\main.js'], '42, from its source', 0, cacheEnv);
checkThat('runs them without compiling again', copies().join() === kept.join() && stamps() === keptStamps, copies().join(', '));
fs.writeFileSync(path.join(folder, 'cached', 'twice.js'), lines('export const twice = (n) => n * 3;'));
check('compiles a changed file again', ['//Cache', 'cached\\main.js'], '63, from its source', 0, cacheEnv);
checkThat('replaces that file\'s copy, and keeps the other', copies().length === 2 && copies()[0] === kept[0] && copies()[1] !== kept[1], copies().join(', '));
check('runs a file the compiler refuses from its source', ['//Cache', 'cached\\awaits.js'], 'awaited 4', 0, cacheEnv);
checkThat('keeps no copy of it', !copies().some((name) => name.startsWith('awaits.js.')), copies().join(', '));
check('refuses //Cache with //C', ['//Cache', '//C', 'cached\\main.js'], 'Uncaught Error: //Cache keeps the copies of an ordinary run; //C writes them to dist instead', 1, cacheEnv);
check('refuses //Cache with //debugger', ['//Cache', '//debugger', 'cached\\main.js'], 'Uncaught Error: //debugger runs a file as it is; leave out //Cache', 1, cacheEnv);

// //S keeps //Cache for later runs; an APPDATA of their own keeps it from the rest.
const savedEnv = { env: { APPDATA: path.join(folder, 'appdata-cache'), XSCRIPT_CACHE: path.join(folder, 'cache-saved') } };

fs.mkdirSync(savedEnv.env.APPDATA);
check('saves //Cache with //S', ['//S', '//Cache', 'cached\\main.js'], '63, from its source', 0, savedEnv);
fs.rmSync(savedEnv.env.XSCRIPT_CACHE, { recursive: true, force: true });
check('runs a later file compiled, by the saved //Cache', ['cached\\main.js'], '63, from its source', 0, savedEnv);
checkThat('keeps its copies', fs.existsSync(savedEnv.env.XSCRIPT_CACHE) && fs.readdirSync(savedEnv.env.XSCRIPT_CACHE).some((name) => name.startsWith('main.js.')), 'no copy of main.js');
check('refuses a file with //repl', ['//repl', 'app\\main.js'], 'Uncaught Error: //repl reads code from the console; it takes no file', 1);
checkRepl('runs entries with //repl, keeping what they declare', [
    'let x = 2', 'x', '.es3', 'x * 21', 'const list = [1,', '2]', 'list.length', 'nope(', '.break', 'missing', '.nothing', '.exit'
], [
    '.help lists the commands.',
    '> bl$.declareGlobals(["x"]); x = bl$.UNINIT;',
    'x = 2;',
    'undefined',
    '> x;',
    '2',
    "> Each entry's ES3 is hidden.",
    '> 42',
    '> ... undefined',
    '> 2',
    "> ... > Uncaught TypeError: 'missing' is undefined",
    '> No command .nothing; .help lists them.',
    '> '
]);
check('prints its usage', [], USAGE_END, 1);
check('prints its usage for //?, exit 0', ['//?'], USAGE_END);
check('needs a target after //C', ['//C'], USAGE_END, 1);
check('refuses //E', ['//E:VBScript', 'app\\main.js'], 'xscript: //E:VBScript is refused: it would choose the engine for xscript.js itself, and baseline runs on JScript.', 1);
check('refuses an unknown switch, as cscript does', ['//Q', 'app\\main.js'], 'Input Error: Unknown option "//Q" specified.', 1);
check('shows the logos with //Logo', ['//Logo', 'app\\main.js'], 'Created by Ephellon Grey. All rights reserved.', 0, { has: true });
check('shows the logograph plainly under NO_COLOR', ['//Logo', 'app\\main.js'], '{ [base line] }', 0, { has: true, env: { NO_COLOR: '1' } });
check('paints the logograph a character at a time under FORCE_COLOR', ['//Logo', 'app\\main.js'], PAINTED, 0, { has: true, env: { NO_COLOR: null, FORCE_COLOR: '1' } });
check('reports a thrown error, exit 1', ['throws.js'], 'Uncaught TypeError: on purpose', 1);
check("reports a timer's error, exit 1", ['timer.js'], 'Uncaught RangeError: later', 1);
check('reports a failed async main(), exit 1', ['main.js'], 'Uncaught (in promise) Error: main failed', 1);
check('reports a rejection nothing handled, exit 1', ['lost.js'], 'Uncaught (in promise) TypeError: lost', 1);
check('keeps quiet about a handled rejection', ['handled.js'], 'handled');
check('reports a rejection handled only by a later timer, exit 1', ['late.js'], 'Uncaught (in promise) Error: late', 1);
check('reports a top-level await that threw, exit 1', ['awaits.js'], 'Uncaught (in promise) Error: after await', 1);
check('shows no thrown error under //B, exit 0', ['//B', 'throws.js'], '');
check("shows no timer's error under //B, exit 0", ['//B', 'timer.js'], '');
check('shows no lost rejection under //B, exit 0', ['//B', 'lost.js'], '');
check('keeps XSCRIPT_OPTIONS from the programs a script starts', ['//T:30', 'child.js'], '[%XSCRIPT_OPTIONS%]');

check('imports a component from a script: module beside the file', ['component.js'], 'hi, Sam, second');
check('imports it from the compiled copy in dist too', ['//C', '//R', 'component.js'], 'hi, Sam, second');
check('refuses a named import from a script: module', ['named.js'], '  |' + ' '.repeat(9) + "^ Uncaught SyntaxError: A script: module has only a default export, the component itself: import NAME from 'script:pack.wsc' (at named.js:1:10)", 1, { has: true });
const POINTER = [
    ' 2|const a = 1;',
    ' 3|const b = 2;',
    ' 4|function f() {',
    ' 5|\tlet x = ;',
    "  |\t        ^ Uncaught SyntaxError: Unexpected ';' (at pointer.js:5:10)",
    ' 6|}',
    ' 7|const c = 3;',
    ' 8|const d = 4;'
];

checkLines('points at a syntax error, with the lines around it', ['pointer.js'], POINTER, 1);
checkLines('points at it when compiling too', ['//C', 'pointer.js'], POINTER, 1);
checkLines("shows an imported module's own lines", ['imports-bad.js'], [
    ' 1|export const y = 1;',
    ' 2|export const z = ;',
    "  |                 ^ Uncaught SyntaxError: Unexpected ';' (at broken\\bad.js:2:18)",
    ' 3|'
], 1);
checkLines('shows nothing under //B, exit 0', ['//B', 'pointer.js'], [''], 0);

// A regex literal the matcher cannot run yet is refused at the literal. Its
// message holds a character outside ASCII, which the console's code page prints
// its own way, so the line is matched around it.
const AT_LITERAL = /^  \| {14}\^ Uncaught UnsupportedError: Strings in v-flag classes \(\\q\{.+\}\) are not supported yet .* \(at strings\.js:2:15\)$/;

checkPattern('points at a regex literal the matcher cannot run yet', ['strings.js'], AT_LITERAL, 1, { any: true });
checkPattern('points at it when compiling too', ['//C', 'strings.js'], AT_LITERAL, 1, { any: true });

const PLAIN = ['// greet', 'const name = "Ada";', 'console.log(`hi ${name}`);'];
const SHINE = PLAIN.map((text, index) => ' ' + (index + 1) + '|' + text);
const ESC   = String.fromCharCode(27) + '[';
const paint = (code, text) => ESC + code + 'm' + text + ESC + '0m';

checkLines('highlights a file, without line numbers', ['//highlight', 'shine.js'], PLAIN, 0, { env: { NO_COLOR: '1', FORCE_COLOR: null } });
checkLines('numbers its lines with //highlight:lines', ['//highlight:lines', 'shine.js'], SHINE, 0, { env: { NO_COLOR: '1', FORCE_COLOR: null } });
checkLines('paints each kind of word in its color', ['//highlight:lines', 'shine.js'], [
    paint(90, ' 1|') + paint(90, '// greet')
    , paint(90, ' 2|') + paint(35, 'const') + ' ' + paint(31, 'name') + ' ' + paint(36, '=') + ' ' + paint(32, '"Ada"') + ';'
    , paint(90, ' 3|') + paint(31, 'console') + '.' + paint(94, 'log') + '(' + paint(32, '`hi ') + paint(36, '${') + paint(31, 'name') + paint(36, '}') + paint(32, '`') + ');'
], 0, { env: { FORCE_COLOR: '1', NO_COLOR: null } });
checkLines('ignores every other switch with //highlight, in any case', ['//C', '//R', '//O:minify', '//Highlight:Lines', 'shine.js'], SHINE, 0, { env: { NO_COLOR: '1', FORCE_COLOR: null } });
highlight_compiles_nothing: {
    const compiled = fs.existsSync(path.join(folder, 'dist', 'shine.js'));

    failures += compiled ? 1 : 0;
    console.log(compiled ? 'FAIL  compiles nothing with //highlight: dist/shine.js was written' : 'ok    compiles nothing with //highlight');
}
checkLines('prints the file as it is without the highlight folder, even with :lines', ['//highlight:lines', 'shine.js'], PLAIN, 0, { command: path.join(folder, 'bare', 'xscript.bat'), env: { FORCE_COLOR: '1', NO_COLOR: null } });
check('compiles and runs a minified copy with //C //R //O:minify', ['//C', '//R', '//O:minify', 'app\\main.js', 'Min'], 'hello, Min');
minified_copy: {
    const minified = fs.readFileSync(path.join(app, 'dist', 'main.js'), 'utf8').trim();
    const oneLine  = !/\n/.test(minified.trim()) && /^\/\* @baseline [0-9a-f]{16} /.test(minified);

    failures += oneLine ? 0 : 1;
    console.log(oneLine ? 'ok    writes the minified copy on one line, its header kept' : `FAIL  writes the minified copy on one line, its header kept: got ${minified.split('\n').length} lines`);
}
check('takes //O for a run too, in any case', ['//O:Typify', 'app\\main.js', 'Typ'], 'hello, Typ');
check('refuses an output format it does not know', ['//C', '//O:fancy', 'app'], `Uncaught TypeError: The 'outputFormat' option must be "minify", "beautify" or "typify"`, 1);
check('compiles a module into a component with //C:wsc', ['//C:wsc', 'offer.js'], `compiled ${path.join(folder, 'offer.js')} into ${path.join(folder, 'dist', 'offer.wsc')}`);
check('offers each kind of member to plain JScript', ['//nologo', 'plain-user.js'], 'hi, Sam | 42 | timer ran | 1.0 | 6 | shared 1 | pong | 42', 0, { command: 'cscript' });
check('offers them to ESX through script: imports', ['esx-user.js'], 'hi, Ada | 2 | pong');
check('loads the runtime BASELINE_JS names', ['//nologo', 'plain-user.js'], 'hi, Sam | 42 | timer ran | 1.0 | 6 | shared 1 | pong | 42', 0, { command: 'cscript', env: { BASELINE_JS: path.join(ROOT, 'baseline.js') } });
check('fails without the runtime BASELINE_JS names', ['esx-user.js'], 'Uncaught Error: Cannot load the component ' + path.join(folder, 'dist', 'offer.wsc') + '#Greeter: GetObject gave no reason; check that the file exists and that its scripts run', 1, { env: { BASELINE_JS: path.join(folder, 'no-baseline.js') } });
check('refuses a default export with //C:wsc', ['//C:wsc', 'defaults.js'], `Uncaught Error: //C:wsc cannot offer a default export (${path.join(folder, 'defaults.js')}): component.default is a syntax error in JScript, so give it a name`, 1);
check('refuses a folder with //C:wsc', ['//C:wsc', 'parts'], `Uncaught Error: //C:wsc compiles one module into a component; ${path.join(folder, 'parts')} is a folder`, 1);
check('runs a .wsf job: an object, a resource, src= and shared globals', ['basic.wsf', 'Sam'], 'Hello & welcome, SAM! (1, 1 < 2)');
check('runs the first job with marked scripts by default', ['pair.wsf'], 'modern job: 2,4');
check('runs the job //Job names', ['//Job:legacy', 'pair.wsf'], 'legacy job');
check('takes a job name in any case', ['//Job:MODERN', 'pair.wsf'], 'modern job: 2,4');
check('refuses a job the file lacks', ['//Job:missing', 'pair.wsf'], 'Uncaught Error: This .wsf file has no job "missing"', 1);
check('runs only the marked scripts of a job that has some', ['mixed.wsf'], 'only the marked script');
check('reads a file without an XML declaration as WSH does', ['loose.wsf'], 'loose file: true & no CDATA');
check('refuses a VBScript script', ['//Job:vbs', 'refused.wsf'], "Uncaught Error: xscript runs JavaScript; this job's script on line 3 is VBScript", 1);
check('refuses a <reference>', ['//Job:ref', 'refused.wsf'], 'Uncaught Error: <reference> is not supported: write the constants it would define as values', 1);
check('refuses an <object> with events', ['//Job:events', 'refused.wsf'], 'Uncaught Error: <object id="dict"> asks for events, which are not supported', 1);
check('makes an <object> from its classid', ['//Job:classid', 'refused.wsf'], 'by classid: 1');
check("gives an error the line it has in the file", ['//Job:error', 'refused.wsf'], '   |' + ' '.repeat(19) + "^ Uncaught SyntaxError: Unexpected ';' (at refused.wsf:10:20)", 1, { has: true });
check('refuses //C for a .wsf file', ['//C', 'basic.wsf'], 'Uncaught Error: //C compiles .js files; a .wsf file runs as it is: xscript basic.wsf', 1);
check('refuses //debugger for a .wsf file', ['//debugger', 'basic.wsf'], 'Uncaught Error: //debugger runs a .js file; basic.wsf is a Windows Script File', 1);
check('refuses //debugger for a compiled file', ['//debugger', 'app\\dist\\main.js'], 'Uncaught Error: //debugger runs source code; main.js was compiled, so debug the file it was compiled from', 1);
check('refuses //debugger with //C', ['//C', '//debugger', 'app\\main.js'], 'Uncaught Error: //debugger runs a file as it is; leave out //C', 1);
check('runs a .wsf file through run.js too', ['//nologo', path.join(ROOT, 'run.js'), 'basic.wsf', 'Kim'], 'Hello & welcome, KIM! (1, 1 < 2)', 0, { command: 'cscript' });

run(XSCRIPT, ['//H:WScript', 'host.js', 'wscript-ran.txt']);
checkFile('runs under wscript.exe for //H:WScript', 'wscript-ran.txt', 'wscript.exe');
run(XSCRIPT, ['//H:CScript', 'host.js', 'cscript-ran.txt']);
checkFile('runs under cscript.exe for //H:CScript', 'cscript-ran.txt', 'cscript.exe');

check('saves switches with //S', ['//S', '//Logo'], 'Command line options are saved.');
checkFile('saves them in APPDATA', path.join('appdata', 'xscript', 'options.txt'), ' //Logo');
check('takes the saved switches first', ['app\\main.js'], 'Created by Ephellon Grey. All rights reserved.', 0, { has: true });
check('lets the command line change them', ['//NoLogo', 'app\\main.js'], 'hello, world');
check('saves no switches with //S alone', ['//S'], 'Command line options are saved.');
check('then takes none', ['app\\main.js'], 'hello, world');

check('still runs a file through run.js', ['//nologo', path.join(ROOT, 'run.js'), 'app\\main.js', 'Bo'], 'hello, Bo', 0, { command: 'cscript' });
check('still compiles through compile.js', ['//nologo', path.join(ROOT, 'compile.js'), 'app'], 'compiled ' + path.join(app, 'main.js'), 0, { command: 'cscript' });

fs.rmSync(folder, { recursive: true, force: true });
console.log(failures ? `${failures} failed` : 'all passed');
process.exitCode = failures ? 1 : 0;
