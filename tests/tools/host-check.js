// host-check.js
// Checks what only a WSH host can show: assignment through a COM object's
// parameterized property (R-ASSIGN-2), typeof of COM members (D28), a COM
// object called as a function, optional calls of COM methods (R-OPT-1), String
// objects as native code and JScript's own boxing see them (D29), how a
// compiled program leaves the event loop to the code that runs it (R7, R11),
// when baseline.eval's `drain` option runs it, the rejection tracker's count, which no program can read, and which programs
// turn on the copy of the legacy RegExp statics, which a program that cannot
// read them cannot see either.
// Each snippet runs compiled and under baseline.eval and must give the stated
// result; Node cannot be the reference, since it has no COM objects, does not
// box a strict function's `this`, and runs no compiled footers.
//
// Usage: cscript //nologo tests\tools\host-check.js

var checkFolder = WScript.ScriptFullName.replace(/[\\\/][^\\\/]*$/, '');

/*
 * readText
 * Reads a whole file as UTF-8.
 */
function readText(path /*:string*/) /*:string*/ {
    var stream = new ActiveXObject("ADODB.Stream")
        , text;

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.LoadFromFile(path);
    text = stream.ReadText();
    stream.Close();

    return text;
}

eval(readText(checkFolder + '\\..\\..\\baseline.js'));

// A Windows Script Component package for the script: checks: two components, and
// a method that counts its calls, to tell one instance from two.
var hostWsc = new ActiveXObject("WScript.Shell").ExpandEnvironmentStrings("%TEMP%") + "\\baseline-host-check.wsc";

(function(file) {
    file.Write([
        '<?xml version="1.0"?>',
        '<package>',
        '<component id="First"><public><method name="hello"/><method name="count"/></public>',
        '<script language="JScript"><![CDATA[ var calls = 0; function hello(name) { return "hi, " + name; } function count() { return ++calls; } ]]></script></component>',
        '<component id="Second"><public><property name="kind" get="getKind"/></public>',
        '<script language="JScript"><![CDATA[ function getKind() { return "second"; } ]]></script></component>',
        '</package>'
    ].join('\r\n'));
    file.Close();
})(new ActiveXObject("Scripting.FileSystemObject").CreateTextFile(hostWsc, true));

/*
 * nativeRead / nativeCall
 * Native code for the String checks: an index read, and a call JScript makes
 * itself, which boxes a string `this`.
 */
function nativeRead(object /*:any*/, key /*:any*/) /*:any*/ {
    return object[key];
}

function nativeCall(fn /*:function*/, self /*:any*/) /*:any*/ {
    return fn.call(self);
}

/*
 * nativeEval
 * Runs compiled output natively, as cscript runs a compiled file: not through
 * baseline.globalEval or an import, so the program is the outermost one.
 */
function nativeEval(code /*:string*/) /*:any*/ {
    return eval(code);
}

/*
 * staticsMismatches
 * The sources of STATICS_SOURCES whose compiling does not turn the legacy
 * RegExp statics' copy on or leave it off as stated; the switch is put back.
 */
var STATICS_SOURCES = [
    ['var r = new RegExp("a"); r.test("a");', false]
    , ['RegExp("a").test("a")', false]
    , ['x instanceof RegExp', false]
    , ['RegExp.prototype.exec.call(/a/, "a")', false]
    , ['RegExp.escape("a.b")', false]
    , ['x instanceof Function && Function.prototype.call', false]
    , ['function f(RegExp) { return RegExp.$1; }', false]
    , ['let RegExp = 1; RegExp.lastMatch', false]
    , ['obj.eval(1); baseline.eval("1")', false]
    , ['"a".replace(/(a)/, "$1")', false]
    , ['RegExp.$1', true]
    , ['RegExp.lastMatch', true]
    , ['RegExp.index + RegExp.lastIndex + RegExp.input', true]
    , ['RegExp["$&"]', true]
    , ['RegExp[Symbol.species]', true]
    , ['RegExp?.$1', true]
    , ['var R = RegExp; R.$1', true]
    , ['f(RegExp)', true]
    , ['globalThis.RegExp.$1', true]
    , ['const { $1 } = RegExp', true]
    , ['typeof RegExp', true]
    , ['(0, eval)("1")', true]
    , ['new Function("return 1")', true]
    , ['Function.call(null, "x")', true]
    , ['class C { m() { return () => RegExp.rightContext; } }', true]
];

/*
 * staticsMismatches
 * The sources of STATICS_SOURCES whose compiling sets baseline.legacyStatics other
 * than the table says.
 */
function staticsMismatches() /*:string*/ {
    var was = baseline.legacyStatics
        , out = [];

    statics_sources: for(var index = 0; index < STATICS_SOURCES.length; ++index) {
        baseline.legacyStatics = false;
        baseline(STATICS_SOURCES[index][0]);

        if(baseline.legacyStatics !== STATICS_SOURCES[index][1])
            out.push(STATICS_SOURCES[index][0]);
    }

    baseline.legacyStatics = was;

    return out.join(' / ');
}

// Each snippet reads `dictionary`, a fresh Scripting.Dictionary holding a = 1,
// and leaves its answer as the program's last expression statement's value.
// A fourth entry gives the options both modes get; a fifth, the result
// baseline.eval gives instead of the stated one.
var checks = [
    ['put a new key', "dictionary.Item('b') = 7; dictionary.Item('b') + ':' + dictionary.Count", '7:2']
    , ['put an existing key', "dictionary.Item('a') = 5; dictionary.Item('a')", '5']
    , ['computed method name', "const name = 'Item'; dictionary[name]('c') = 9; dictionary.Item('c')", '9']
    , ['the expression is the value', "const value = (dictionary.Item('z') = 11); value + ':' + dictionary.Item('z')", '11:11']
    , ['compound assignment', "dictionary.Item('a') += 4; dictionary.Item('a')", '5']
    , ['logical assignment is not allowed', "let threw = 'none'; try { baseline(\"d.Item('a') ||= 8\"); } catch(error) { threw = error.constructor.name; } threw", 'SyntaxError']
    , ['arguments before the value', "const order = []; dictionary.Item((order.push('key'), 'k')) = (order.push('value'), 2); order.join()", 'key,value']
    , ['an ordinary object still throws', "let threw = 'none'; const o = { m() { return 1; } }; try { o.m() = 2; } catch(error) { threw = error.constructor.name; } threw", 'ReferenceError']
    , ['the call runs before the throw', "const seen = []; const p = { m() { seen.push('called'); } }; try { p.m() = (seen.push('value'), 1); } catch(error) {} seen.join()", 'called']
    , ['typeof a COM method', "typeof dictionary.Item + ',' + typeof dictionary.Add", 'unknown,unknown']
    , ['typeof a COM property and object', "typeof dictionary.Count + ',' + typeof dictionary", 'number,object']
    , ['typeof through a variable', "const method = 'Exists'; typeof dictionary[method]", 'unknown']
    , ['assigning to a call of a COM object', "const d = new ActiveXObject('Scripting.Dictionary'); let error = 'none'; try { d('n') = 4; } catch(e) { error = e.name; } [error, d.Count].join()", 'ReferenceError,1']
    , ['a COM object called as a function', "const environment = new ActiveXObject('WScript.Shell').Environment('Process'); [typeof environment('PATH'), environment('NO_SUCH_VARIABLE_HERE') === '']", 'string,true']
    , ['optional call of a COM method', "[dictionary.Exists?.('a'), dictionary?.Exists?.('z'), dictionary?.Item('a'), dictionary?.['Exists']?.('a')].join()", 'true,false,1,true']
    , ['an optional chain through COM members', "const fso = new ActiveXObject('Scripting.FileSystemObject'), nothing = null; [fso?.GetExtensionName?.('a.txt'), fso.GetBaseName?.('b.txt'), nothing?.method?.(), (fso?.GetFileName)('c\\\\d.txt')].join()", 'txt,b,,d.txt']
    , ['legacy RegExp statics after exec', "/(\\d+)-(\\w)/.exec('id 42-x'); RegExp.$1 + '|' + RegExp.$2 + '|' + RegExp.lastMatch", '42|x|42-x']
    , ['legacy RegExp statics after replace', "'a1b22'.replace(/\\d+$/, '#'); RegExp.lastMatch + '|' + RegExp.leftContext", '22|a1b']
    , ['the statics wait for a program that can read them', "baseline.legacyStatics = false; const was = nativeEval('RegExp.$1'); /(\\d+)/.exec('n 7319'); const off = nativeEval('RegExp.$1') === was; baseline.legacyStatics = true; /(\\d+)/.exec('n 8'); const on = nativeEval('RegExp.$1'); baseline.legacyStatics = false; off + ':' + on", 'true:8']
    , ['programs that can read the statics', "staticsMismatches()", '']
    // A COM collection iterates through JScript's Enumerator (D42): every form,
    // once only (a forward-only query enumerates once), and a host object that is
    // not a collection is still not iterable.
    , ['for-of and spread over a COM collection', "const files = new ActiveXObject('Scripting.FileSystemObject').GetFolder(checkFolder).Files; let n = 0; for(const file of files) n += typeof file.Name === 'string' ? 1 : 0; [n === files.Count, [...files].length === files.Count].join()", 'true,true']
    , ['a dictionary iterates its keys', "dictionary.Add('b', 2); const [first, ...rest] = dictionary; [[...dictionary].join(), first, rest.join(), Array.from(dictionary, (key) => key + '!').join(), new Set(dictionary).size, Iterator.from(dictionary).toArray().join()].join(' ')", 'a,b a b a!,b! 2 a,b']
    , ['a forward-only query is enumerated once', "const query = GetObject('winmgmts:').ExecQuery('SELECT Name FROM Win32_OperatingSystem', 'WQL', 48); [...query].length", '1']
    , ['a COM object that is no collection', "let threw = 'none'; try { for(const item of new ActiveXObject('WScript.Shell')); } catch(error) { threw = error.name + ': ' + error.message; } threw", 'TypeError: object is not iterable']
    , ['native code reads a new String', "const s = new String('ab'); nativeRead(s, 0) + nativeRead(s, 1) + ':' + nativeRead(Object('ab'), 0)", 'ab:undefined']
    , ['a native call\'s strict this', "nativeCall(function() { 'use strict'; return typeof this + ':' + this[1]; }, 'ab')", 'string:b']
    , ['a native call\'s sloppy this', "nativeCall(function() { return typeof this + ':' + this[1] + ':' + (1 in this); }, 'ab')", 'object:b:false']
    , ['"ban assists"', "nativeCall(function() { return this[1] + ':' + this.length; }, 'ab')", 'undefined:2', { ban: ['assists'] }, 'b:2']
    , ['"ban assists" and Symbol.toPrimitive', "const o = { [Symbol.toPrimitive]() { return 5; } }; String(o * 2) + ':' + String(o + 1) + ':' + `${o}`", 'NaN:[object Object]1:5', { ban: ['assists'] }, '10:6:5']
    , ['"ban assists" and Proxy', "const p = new Proxy({ a: 1 }, {}); String(p.a) + ':' + ('a' in p) + ':' + Reflect.get(p, 'a') + ':' + Object.keys(p)", 'undefined:false:1:a', { ban: ['assists'] }, '1:true:1:a']
    , ['native code reads a proxy\'s shell', "const p = new Proxy({ a: 1 }, {}); String(nativeRead(p, 'a')) + ':' + String(p.a)", 'undefined:1']
    // An engine RegExp (one JScript cannot run as written) holds its source and
    // flags in its state: a native read finds RegExp.prototype's (D12), and
    // baseline.get, as a host reads it, finds its own; a plain object's own
    // empty values stay.
    , ['baseline.get reads an engine RegExp\'s fields', "const r = /a(?<n>b)+c/gu; [JSON.stringify(nativeRead(r, 'source')), baseline.get(r, 'source'), baseline.get(r, 'global'), baseline.get(r, 'ignoreCase'), baseline.get(r, 'multiline'), baseline.get(r, 'flags'), JSON.stringify(baseline.get({ source: '' }, 'source')), baseline.get({ global: false }, 'global')].join(' ')", '"" a(?<n>b)+c true false false gu "" false']

    // A compiled program's footer runs the event loop only when nothing else is
    // running it (runtime.endProgram); `hostSeen` is the list the programs log to.
    , ['the footer drains a program run natively', "const seen = []; globalThis.hostSeen = seen; nativeEval(String(baseline(\"const s = hostSeen; Promise.resolve().then(() => s.push('job')); s.push('ran');\"))); seen.push('after'); seen.join()", 'ran,job,after']
    , ['the footer leaves jobs to globalEval\'s caller', "const seen = []; globalThis.hostSeen = seen; baseline.globalEval(String(baseline(\"const s = hostSeen; Promise.resolve().then(() => s.push('job')); s.push('ran');\"))); seen.push('after'); const before = seen.join(); baseline.drain(); before + '/' + seen.join()", 'ran,after/ran,after,job']

    // baseline.eval leaves the event loop to its caller, unless `drain: true`
    // runs it before the call returns; a program that throws leaves it waiting.
    , ['baseline.eval leaves jobs and timers to its caller', "const seen = []; globalThis.hostSeen = seen; baseline.eval(\"hostSeen.push('ran'); setTimeout(() => hostSeen.push('timer'), 0); Promise.resolve().then(() => hostSeen.push('job'));\"); seen.push('after'); const before = seen.join(); baseline.drain(); before + '/' + seen.join()", 'ran,after/ran,after,job,timer']
    , ['baseline.eval with drain: true runs them first', "const seen = []; globalThis.hostSeen = seen; const value = baseline.eval(\"hostSeen.push('ran'); setTimeout(() => hostSeen.push('timer'), 0); Promise.resolve().then(() => hostSeen.push('job')); 7\", { drain: true }); seen.push('after'); seen.join() + ':' + value", 'ran,job,timer,after:7']
    , ['drain: true settles a module that awaits', "const seen = []; globalThis.hostSeen = seen; const pending = baseline.eval(\"await new Promise((resolve) => setTimeout(resolve, 0)); hostSeen.push('module');\", { use: ['module'], drain: true }); seen.push('after'); baseline.promiseState(pending).state + ':' + seen.join()", 'fulfilled:module,after']
    , ['drain: true leaves a throwing program\'s timers waiting', "const seen = []; globalThis.hostSeen = seen; let threw = 'none'; try { baseline.eval(\"setTimeout(() => hostSeen.push('timer'), 0); throw new Error('stop');\", { drain: true }); } catch(error) { threw = error.message; } const before = seen.join(); baseline.drain(); threw + ':' + before + '/' + seen.join()", 'stop:/timer']
    , ['the drain option is baseline.eval\'s', "const why = (run) => { try { run(); return 'none'; } catch(error) { return error.name + ': ' + error.message; } }; [why(() => baseline('1', { drain: true })), why(() => baseline.eval('1', { drain: 'yes' })), why(() => baseline.eval('1', { drain: false }))].join(' | ')", "TypeError: The 'drain' option is baseline.eval's; a compiled program runs the event loop in its footer | TypeError: The 'drain' option must be true or false | none"]
    , ['a precompiled module, through a host loader', "const seen = []; globalThis.hostSeen = seen; const name = 'precompiled-' + (globalThis.hostModules = (globalThis.hostModules || 0) + 1); const files = { [name]: String(baseline(\"hostSeen.push('module'); export const x = 1;\", { use: ['module'] })) }; const loader = baseline.loader; baseline.loader = (path) => files[path]; let ns; try { Promise.resolve().then(() => seen.push('job')); const pending = import(name); seen.push('imported'); ns = baseline.wait(pending); } finally { baseline.loader = loader; } seen.join() + ':' + ns.x", 'module,imported,job:1']
    , ['the header\'s hash is the one Node computes', "/@baseline ([0-9a-f]{16}) /.exec(String(baseline('let a = 12;')))[1]", 'c7caf6a6af01144b']
    , ['a precompiled file, then one character of it changed', "const out = String(baseline('let a = 12;')); const start = out.indexOf('*/ ') + 3; const edited = out.slice(0, start) + out.slice(start).replace('12', '13'); String(baseline(out).precompiled) + ':' + String(baseline(edited).precompiled)", 'true:false']
    , ['globalEval\'s this is the global object', "String(baseline.globalEval('this') === globalThis) + ':' + String(baseline.eval('\"use es3\"; this') === globalThis)", 'true:true']

    // A Symbol's toString through the property layer, and what "ban assists"
    // leaves of it in compiled code (R-PROP-7, D1).
    , ['"ban assists" and a Symbol\'s toString', "const s = Symbol('d'); String(s.toString() === 'Symbol(d)') + ':' + String(Symbol.prototype.toString.call(s) === 'Symbol(d)') + ':' + String(s)", 'false:false:Symbol(d)', { ban: ['assists'] }, 'true:true:Symbol(d)']

    // baseline.promiseState, which no program can compute and Node has no
    // counterpart for in the language.
    , ['baseline.promiseState', "let late; const pending = new Promise((resolve) => { late = resolve; }); const before = baseline.promiseState(pending).state; late(5); baseline.drain(); const rejected = Promise.reject(new Error('no')); rejected.catch(() => {}); baseline.drain(); [before, baseline.promiseState(pending).state, baseline.promiseState(pending).value, baseline.promiseState(rejected).state, baseline.promiseState(rejected).value.message, 'value' in baseline.promiseState(new Promise(() => {})), baseline.promiseState(5), baseline.promiseState({ then() {} })].join()", 'pending,fulfilled,5,rejected,no,false,,']

    // The rejection tracker (§27.2.1.9), counted by baseline.uncaughtErrors:
    // rejections that something handles, the runtime's own included (await,
    // for await, the combinators, baseline.wait); two that nothing handles; and
    // one whose handler comes from a later timer. The last three print a line
    // each on the standard error stream.
    // script: modules (runtime.importModule): a Windows Script Component as the
    // default export, picked by #id, one instance per component, only `default`
    // exported; named imports refused by the parser; and a relative path rebased
    // onto the compiled copy's folder (the `output` option).
    , ['a script: module is a component', "const ns = baseline.wait(import('script:' + hostWsc + '#First')); [ns.default.hello('Sam'), Object.keys(ns).join(), String(ns), baseline.wait(import('script:' + hostWsc + '#Second')).default.kind].join('|')", 'hi, Sam|default|[object Module]|second']
    , ['one instance per component, however its path is written', "const one = baseline.wait(import('script:' + hostWsc + '#First')).default, other = baseline.wait(import('script:' + hostWsc.toUpperCase() + '#First')).default; [one.count(), other.count(), one === other].join()", '1,2,true', null, '3,4,true']
    , ['a script: module refuses named imports', "let threw = 'none'; try { baseline(\"import { hello } from 'script:x.wsc';\", { use: ['module'] }); } catch(error) { threw = error.name + ': ' + error.message; } threw", "SyntaxError: A script: module has only a default export, the component itself: import NAME from 'script:x.wsc' (line 1, column 10)"]
    , ['a missing component', "let threw = 'none'; try { baseline.wait(import('script:' + hostWsc + '.missing')); } catch(error) { threw = error.name + ': ' + error.message.slice(0, 25); } threw", 'Error: Cannot load the component']
    , ['script: paths rebased onto the compiled copy', "const compiled = (from, output) => /importModule\\(\"([^\"]+)\"\\)/.exec(String(baseline(\"import P from '\" + from + \"';\", { use: ['module'], ban: ['headers'], path: 'C:\\\\app\\\\main.js', output })))[1]; [compiled('script:lib/x.wsc#A', 'C:\\\\app\\\\dist\\\\main.js'), compiled('script:x.wsc', 'C:\\\\app\\\\main.js'), compiled('script:lib/x.wsc', 'D:\\\\out\\\\main.js'), compiled('script:C:/y.wsc', 'C:\\\\app\\\\dist\\\\main.js'), compiled('./m.js', 'C:\\\\app\\\\dist\\\\main.js')].join(' ')", 'script:../lib/x.wsc#A script:x.wsc script:C:/app/lib/x.wsc script:C:/y.wsc ./m.js']
    , ['rejections nothing handled are counted', "const count = () => baseline.uncaughtErrors(); let start = count(); Promise.reject(1).catch(() => {}); (async () => { try { await Promise.reject(2); } catch(e) {} })(); Promise.all([Promise.reject(3)]).catch(() => {}); Promise.allSettled([Promise.reject(4)]); (async () => { try { for await (const x of [Promise.reject(5)]); } catch(e) {} })(); try { baseline.wait(Promise.reject(6)); } catch(e) {} baseline.drain(); const handled = count() - start; start = count(); Promise.reject(new Error('expected by host-check')); Promise.reject(new Error('expected by host-check, after finally')).finally(() => {}); baseline.drain(); const lost = count() - start; start = count(); const later = Promise.reject(new Error('expected by host-check, handled too late')); setTimeout(() => later.catch(() => {}), 0); baseline.drain(); [handled, lost, count() - start].join()", '0,2,1']
];

var failures = 0;

checks: for(var index = 0; index < checks.length; ++index) {
    var check = checks[index]
        , modes = ['compiled', 'eval'];

    modes: for(var mode = 0; mode < modes.length; ++mode) {
        var dictionary = new ActiveXObject("Scripting.Dictionary")
            , ban      = check[3] != null ? check[3].ban : []
            , expected = modes[mode] === 'eval' && check.length > 4 ? check[4] : check[2]
            , result;

        dictionary.Add('a', 1);

        // Each snippet is a block, since interpreted Scripts share one realm.
        try {
            result = modes[mode] === 'compiled'
                ? eval(String(baseline('{ ' + check[1] + '\n}', { ban: ['headers'].concat(ban) }).output))
                : baseline.eval('{ ' + check[1] + '\n}', { ban: ban });
        } catch(error) {
            result = 'threw ' + (error.name || typeof error) + ': ' + (error.message || error.description);
        }

        if(String(result) !== expected) {
            ++failures;
            WScript.Echo('FAIL  ' + modes[mode] + '  ' + check[0] + ': expected ' + expected + ', got ' + result);
        }
    }
}

WScript.Echo(checks.length * 2 - failures + ' of ' + checks.length * 2 + ' host checks pass');
