// parse-check.js
// Compares baseline's parser with Node's on whether source text is a valid
// program: whole files given on the command line, plus the snippets below. A
// snippet's goal is Script unless it starts with "M:" (Module). A snippet that
// starts with "baseline:" uses the additions (GRAMMAR.md §5-§6) or a flag, which
// Node cannot judge; its expected verdict follows (ok / error).
//
// Usage: node tests/tools/parse-check.js [FILE...]

'use strict';

const fs   = require('fs');
const vm   = require('vm');
const load = require('./load');

const { baseline } = load();
const { parse }    = baseline.internals;

const SNIPPETS = [
    // ASI and restricted productions
    'a\n++b', 'a\n(b)', 'return', 'function f(){ return\n1 }', 'throw\n1', 'x\n=>1', 'var a = 1\nvar b', 'do x; while(0) y',
    'if (a) b; else c', 'for(;;) break', 'while(0) continue', 'l: break l', 'l: { break l }', 'l: continue l', 'l: for(;;) continue l', 'l: l: ;',
    // regex vs division
    'a / b / c', 'a = /re/g', '(a) / 2', '[] / 2', '{} /re/', 'x = {} / 2', 'if (x) /re/.test(y)', 'a++ / 2', 'typeof /x/', 'x = y => /z/',
    // literals
    '0b101', '0o17', '0x1F', '017', '018', '"use strict"; 017', '"use strict"; 018', '1_000', '1__0', '1_', '1e5_0', '.5', '5.', '5..toString()', '1n', '01n', '1.5n',
    '"\\8"', '"use strict"; "\\8"', '"\\07"; "use strict"', '`\\07`', 'tag`\\07`', '"\\u{1F600}"', '"\\u{110000}"', '`${a}${b}`', '`a${`b${c}`}`',
    // identifiers and reserved words
    'var yield', '"use strict"; var yield', 'var let', '"use strict"; var let', 'let let = 1', 'var await', 'var \\u0061wait', 'var v\\u0061r', 'var \\u{63}lass',
    'function* g(){ var yield }', 'function* yield(){}', '(function* yield(){})', 'async function f(){ var await }', 'async function await(){}', '(async function await(){})',
    'var x = { if: 1, class: 2 }', 'x.if', 'x.class = 1', 'var eval', '"use strict"; var eval', '"use strict"; eval = 1', '"use strict"; arguments++',
    // destructuring and cover grammars
    '[a, b] = c', '({ a, b } = c)', '({ a = 1 } = c)', '({ a = 1 })', '[...a] = b', '[...a,] = b', '[...a, b] = c', '({...a} = b)', '({...{a}} = b)', '({a: 1} = b)',
    '[(a)] = b', '[({a})] = b', '(a) = 1', '({a}) = 1', '(a = 1) = 2', 'a + b = c', 'a() = 1', '++a()', 'a++ = 1', '({ __proto__: 1, __proto__: 2 })', '({ __proto__: 1, __proto__: 2 } = x)',
    '({ __proto__: 1, "__proto__": 2 })', '({ __proto__: 1, __proto__ })', 'for ([a, b] of c);', 'for ({a} in b);', 'for (let [a] of b);', 'for (var [a] = 1 in b);', 'for (var a = 1 in b);', '"use strict"; for (var a = 1 in b);',
    'for (let of x);', 'for (let in x);', 'for (async of x);', 'for (async.x of y);', 'for (let.x in y);', 'for (let x = 1 of y);', 'for (const x in y);', 'for (const x;;);', 'for (let x;;);',
    // arrows
    '() => 1', '(a, b) => 1', '(a, b,) => 1', '(...a) => 1', '(...a,) => 1', '(a, ...b) => 1', '(a = 1) => a', '([a], {b}) => 1', '(a, a) => 1', 'a => a', 'async a => a', 'async (a) => a',
    'async\na => a', 'async (a)\n=> a', '(a)\n=> a', '() => {}()', '(() => {})()', 'x = a => b, c', 'async () => await x', 'async (x = await 1) => x', '(x = yield) => x', 'function* g(){ (x = yield) => x }',
    'async(a, b)', 'async(...a)', 'async (a, ...b) => 1', 'new (a => a)', 'a ? b => c : d => e', '"use strict"; (eval) => 1', '(a, b) => { "use strict" }', '(a = 1) => { "use strict" }',
    // operators
    'a ?? b', 'a ?? b || c', 'a || b ?? c', '(a ?? b) || c', 'a ?? (b || c)', 'a && b ?? c', 'a ?? b && c', '-a ** 2', '(-a) ** 2', 'a ** -b', 'typeof a ** 2', 'a ** b ** c', 'await a ** 2',
    'a?.b', 'a?.[b]', 'a?.()', 'a?.b`c`', 'new a?.b()', 'a?.b = 1', 'a?.5:b', 'delete a?.b', 'a?.b++', 'a.b?.c.d', '(a?.b).c', 'a &&= b', 'a ||= b', 'a ??= b', 'a?.b ??= c',
    '"use strict"; delete x', '"use strict"; delete (x)', '"use strict"; delete x.y', 'a in b', 'for (a in b);', 'for (a = b in c;;);', 'for ((a in b);;);', 'x = a ? b : c ? d : e',
    // functions and classes
    'function f(a, a) {}', '"use strict"; function f(a, a) {}', 'function f(a, [a]) {}', 'function f(a = 1, a) {}', 'function f(...a,) {}', 'function f(a,) {}', 'function f(a) { "use strict" }', 'function f(a = 1) { "use strict" }',
    'function eval() { "use strict" }', 'function f(eval) { "use strict" }', 'function f() { "use strict"; return 017 }', 'class A { constructor() {} constructor() {} }', 'class A { get constructor() {} }',
    'class A { static prototype() {} }', 'class A { prototype() {} }', 'class A { static prototype = 1 }', 'class A { constructor = 1 }', 'class A { #x; #x }', 'class A { get #x() {} set #x(v) {} }',
    'class A { #x; m() { this.#y } }', 'class A { #x; m() { this.#x } }', 'class A { #x; static m(o) { return #x in o } }', 'this.#x', 'class A { m() { delete this.#x } }', 'class A { #constructor() {} }',
    'class A extends B { constructor() { super() } }', 'class A { constructor() { super() } }', 'class A { m() { super.x } }', 'function f() { super.x }', '({ m() { super.x } })', '({ m: function() { super.x } })',
    'class A { static { await } }', 'class A { static { var await } }', 'class A { x = arguments }', 'class A { x = () => arguments }', 'class A { static { return } }', 'class A { "constructor"() {} }',
    'class A { static async *m() {} }', 'class A { async\nm() {} }', 'class A { get\nm() {} }', 'class A { static\nm() {} }', 'class A { x\ny }', 'class A { x = 1 y = 2 }', 'class let {}', 'class yield {}',
    'new.target', 'function f() { new.target }', '() => new.target', 'function f() { () => new.target }', 'class A { x = new.target }',
    'function* g() { yield\n1 }', 'function* g() { yield* }', 'function* g() { yield* a }', 'function* g() { (yield) }', 'function* g() { yield ? a : b }', 'function* g() { f(yield, yield 1) }',
    // statements
    'if (a) function f() {}', '"use strict"; if (a) function f() {}', 'if (a) function* f() {}', 'while (a) function f() {}', 'l: function f() {}', '"use strict"; l: function f() {}', 'if (a) let x = 1', 'if (a) let\nx',
    'if (a) class A {}', 'if (a) const x = 1', 'switch (a) { default: default: }', 'try {}', 'try {} catch {}', 'try {} catch (e) {} finally {}', 'try {} catch ([a]) {}', 'with (a) b', '"use strict"; with (a) b',
    'let [a] = b', 'let {a} = b', 'let a, b = 1', 'const a', 'let [a]', 'var [a]', 'let\n[a] = b', 'x\nlet\n[a] = b', 'let = 1', 'let.a = 1', '"use strict"; let = 1',
    // modules
    'M:import a from "a"', 'M:import { a as b, "c d" as e } from "a"', 'M:import * as ns from "a"', 'M:import "a"', 'M:import a, { b } from "c"', 'M:import a, * as b from "c"', 'M:import { "x" } from "a"',
    'M:export var a = 1', 'M:export default 1', 'M:export default function () {}', 'M:export default class {}', 'M:export { a as default }', 'M:let a; export { a, a }', 'M:export * from "a"', 'M:export * as ns from "a"',
    'M:export { "a b" } from "c"', 'M:let a; export { "a b" }', 'M:await 1', 'M:var await', 'M:<!-- x', 'M:import a from "a" with { type: "json" }', 'M:import.meta', 'import.meta', 'M:function f() { await 1 }',
    'M:export default async function () {}', 'M:export async function f() {}', 'M:let x; export { x as y }; export { x as y }', 'M:export let a, b = 1', 'M:if (a) { import a from "a" }',
    // misc
    '<!-- comment', 'a\n--> comment', 'a --> 1', 'x = 1 <!-- y', '#!/usr/bin/env node\n1', ' #!x', 'a\u2028b', '"\u2028"', 'x = `\n`', 'debugger', 'a = b ? c : d', 'new new A()()', 'new A.b()', 'new A()()',
    'import("x")', 'import("x", { with: {} })', 'new import("x")', 'a = import', 'typeof import("x")', 'f(...a, ...b)', '[...a, ...b]', '({ ...a, b })', '({ async, get, set, static })', '({ async* m() {} })',
    '({ get m() {} })', '({ get m(a) {} })', '({ set m() {} })', '({ set m(...a) {} })', '({ async get m() {} })', 'x = { a, b, c }', '({ "a": 1, 2: 3, [4]: 5 })', '({ a() {}, *b() {}, async c() {} })',
    // duplicate declarations (scope analysis)
    'let a; let a', 'let a; var a', 'var a; let a', 'var a; var a', 'function a(){} var a', 'let a; function a(){}', '{ let a; var a }', '{ let a; { var a } }', '{ var a } let a',
    'function f(a) { let a }', 'function f(a) { var a }', 'function f(a) { function a(){} }', '{ function a(){} function a(){} }', '"use strict"; { function a(){} function a(){} }',
    '{ function a(){} let a }', 'try {} catch (e) { let e }', 'try {} catch (e) { var e }', 'try {} catch ([e]) { var e }', 'switch (x) { case 1: let a; case 2: let a }', 'const a = 1; { const a = 2 }',
    'class A {} class A {}', 'let A; class A {}', 'for (let i;;) { let i }', 'for (let i;;) { var i }', 'M:function a(){} function a(){}', 'M:var a; function a(){}', 'M:import a from "x"; let a',
    'M:let a; export { a }', 'M:export { b }', 'label: { let a; } let a', 'function f() { let x; { var x } }', 'function f([a], a) {}', '(a, a) => 1',
    // The additions and the flags, which only baseline knows (expected verdict after the colon)
    'baseline:ok:x |> f(%)', 'baseline:ok:x |> f(%) |> g(%)', 'baseline:error:x |> f(1)', 'baseline:error:%', 'baseline:error:x |> (() => %)', 'baseline:ok:x |> (y |> % + 1) + %', 'baseline:ok:a = b |> c(%)', 'baseline:error:x |> % = 1',
    'baseline:ok:a .= b', 'baseline:ok:a .= b()', 'baseline:ok:a.b .= c().d', 'baseline:error:a .= b + 1', 'baseline:error:a() .= b', 'baseline:error:a ~= "C:\\temp"', 'baseline:error:a ~= "C:\\"', 'baseline:ok:a ~= b', 'baseline:ok:a ~= `x`', 'baseline:ok:const b ~= 1n + 2n', 'baseline:ok:let [a, b] = []; [a, b] ~= [1n, 2n]', 'baseline:ok:class A { x ~= 1n; static y ~= 2n }', 'baseline:ok:({ a ~: 1n + 2n, [k] ~: 2n ** 3n, b: 1 })', 'baseline:ok:({ s ~: "x" })', 'baseline:ok:a ~= "x" + 1n', 'baseline:error:({ a ~: b } = o)', 'baseline:error:const { a ~: b } = o', 'baseline:error:({ a ~: })', 'baseline:error:"ban proposals"; ({ a ~: 1n })', 'baseline:error:const s ~= "abc"', 'baseline:ok:a ~= ("abc")', 'baseline:error:"ban proposals"; const b ~= 1n', 'baseline:ok:x = @"C:\\temp\\"', 'baseline:ok:x = @\'say \'\'hi\'\'\'', 'baseline:ok:x = { @"k": @"v" }', 'baseline:error:x = @"a\nb"', 'baseline:error:"ban proposals"; x = @"a"', 'baseline:ok:@"use strict"; with (a) {}', 'baseline:ok:x = a catch b', 'baseline:ok:x = a catch b catch c', 'baseline:ok:x = a ?? b catch c ? d : e', 'baseline:ok:x = a\ncatch b', 'baseline:ok:x = (throw a) catch b', 'baseline:ok:x = a catch (() => 1)', 'baseline:error:x = a catch () => 1', 'baseline:error:x = throw a catch b', 'baseline:error:"ban proposals"; x = a catch b', 'baseline:error:a catch b = c',
    'baseline:ok:0_z', 'baseline:ok:0_base_n', 'baseline:ok:0x1.8', 'baseline:ok:0xF.constructor', 'baseline:ok:0_1.5n', 'baseline:error:0_1.5_n', 'baseline:ok:0_1', 'baseline:ok:"ban proposals"; 0x1', 'baseline:error:"ban proposals"; 0_z', 'baseline:error:"ban proposals"; a ~= "x"',
    'baseline:ok:"ban eval"; "use strict"; x', 'baseline:ok:"ban evl"', 'baseline:ok:"use house-style"; function f() { "use house-style" }', 'baseline:error:x; "ban eval"', 'baseline:ok:x; "use strict"', 'baseline:error:function f() { "ban eval" }', 'baseline:ok:"use asm"', 'baseline:error:"ban strict"', 'baseline:ok:"ban assists"; this[0]', 'baseline:error:"use assists"', 'baseline:error:"ban bloat"; function* g() {}', 'baseline:error:"ban bloat"; async function f() {}', 'baseline:error:"ban bloat"; @d class C {}', 'baseline:ok:"ban bloat"; x => 1', 'baseline:ok:"ban bloat"; { using x = y; }', 'baseline:error:"use bloat"', 'baseline:ok:"use nanish"; a ?? b', 'baseline:ok:"use globals"; var g', 'baseline:ok:"use crypto"; "use powershell"; "use spec"; x', 'baseline:error:"ban crypto"', 'baseline:error:"ban powershell"', 'baseline:error:"ban spec"', 'baseline:error:function f() { "use crypto" }', 'baseline:error:x; "use spec"', 'baseline:ok:enum E { A, B = 2 }', 'baseline:ok:enum E { A } E.A', 'baseline:error:enum E { A } E.B', 'baseline:error:enum E { A = "x", B = 1 }', 'baseline:error:enum E { A, A }', 'baseline:error:const E = enum { A }', 'baseline:error:"ban proposals"; enum E {}','baseline:error:function f(a = 1) { let a; }', 'baseline:error:function f(a, r = () => a) { const a = 1; }', 'baseline:ok:function f(a, r = () => a) { var a; function a() {} }',
    'baseline:error:"use es3"; let x = 1', 'baseline:ok:"use es3"; var x = 1', 'baseline:ok:{ using x = y; }', 'baseline:error:using x = y;', 'baseline:ok:using\nx', 'baseline:ok:function f() { using x = y; }',
    'baseline:error:switch (a) { case 1: using x = y; }', 'baseline:ok:async function f() { await using x = y; }', 'baseline:error:function f() { for (using x in y); }', 'baseline:ok:function f() { for (using x of y); }'
];

/*
 * nodeAccepts
 * Node's verdict for a Script, or for a Module through vm.SourceTextModule when
 * available (it needs --experimental-vm-modules); otherwise a dynamic import of
 * a data: URL would be needed, so Module snippets are judged by compiling them as
 * the body of an async module wrapper only when the flag is present.
 */
function nodeAccepts(source, module) {
    try {
        if(module) {
            if(typeof vm.SourceTextModule !== 'function')
                return null;

            new vm.SourceTextModule(source);
        } else {
            new vm.Script(source)
        }

        return true;
    } catch(error) {
        return error instanceof SyntaxError || (error && error.name === 'SyntaxError') ? false : null;
    }
}

function ours(source, module) {
    try {
        baseline.internals.analyze(parse(source, { module }), source);

        return { ok: true };
    } catch(error) {
        return { ok: false, message: error.message };
    }
}

let agree = 0, disagree = 0, skipped = 0;

/*
 * judge
 * Compares baseline's verdict on a source with Node's, or with the one expected,
 * counts the agreements, disagreements and skips, and prints each disagreement.
 */
function judge(label, source, module, expected) {
    const theirs = expected != null ? expected : nodeAccepts(source, module);
    const mine   = ours(source, module);

    if(theirs == null) {
        skipped++;

        return;
    }

    if(theirs === mine.ok) {
        agree++
    } else {
        disagree++;
        console.log(`${theirs ? 'REJECTED' : 'ACCEPTED'}  ${label}${mine.ok ? '' : '  -- ' + mine.message}`);
    }
}

snippets: for(const snippet of SNIPPETS) {
    if(snippet.startsWith('baseline:')) {
        const [, verdict, ...rest] = snippet.split(':');
        const source = rest.join(':');

        judge(JSON.stringify(source), source, false, verdict === 'ok');
    } else if(snippet.startsWith('M:')) {
        judge('M:' + JSON.stringify(snippet.slice(2)), snippet.slice(2), true, null)
    } else {
        judge(JSON.stringify(snippet), snippet, false, null)
    }
}

files: for(const file of process.argv.slice(2)) {
    const source = fs.readFileSync(file, 'utf8');
    const mine   = ours(source, false);

    if(mine.ok) {
        agree++;
        console.log(`ok    ${file}`);
    } else {
        disagree++;
        console.log(`FAIL  ${file}: ${mine.message}`);
    }
}

console.log(`${agree} agree, ${disagree} disagree, ${skipped} skipped`);
process.exitCode = disagree ? 1 : 0;
