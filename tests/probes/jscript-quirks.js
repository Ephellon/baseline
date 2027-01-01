// jscript-quirks.js
// Records how JScript 5.8 (cscript) differs from the spec on facts baseline depends on.
// Each probe prints "name | JScript result | spec result" so CONTRACT.md can cite it.
//
// Run: cscript //nologo tests\probes\jscript-quirks.js

var results = [];

/*
 * probe
 * Runs one check and records what JScript produced next to what the spec requires.
 * A check that throws records the error text instead of a value.
 *
 * Input:  name     — short identifier used in CONTRACT.md
 *         expected — the spec's result, as a string
 *         check    — function returning JScript's result
 * Output: void
 */
function probe(name /*:string*/, expected /*:string*/, check /*:function*/) /*:void*/ {
    var actual;

    try {
        actual = String(check());
    } catch(error) {
        actual = "throws: " + (error.description || error.message || error);
    }

    results.push([name, actual, expected, actual === expected ? "same" : "DIFFERS"].join(" | "));
}

// ---- Syntax the printer must avoid or handle ----
probe('nfe-leak', "undefined", function() {
    return eval("(function() { var f = function g() {}; return typeof g; })()");
});
probe('nfe-identity', "true", function() {
    return eval("(function() { var f = function g() { return g; }; return f() === f; })()");
});
probe('catch-param-leak', "undefined", function() {
    return eval("(function() { try { throw 1; } catch(e) {} return typeof e; })()");
});
probe('block-function-hoist', "undefined", function() {
    return eval("(function() { if(false) { function h() {} } return typeof h; })()");
});
probe('array-trailing-comma', "2", function() {
    return eval("[1, 2,]").length;
});
probe('array-elision-only', "1", function() {
    return eval("[,]").length;
});
probe('object-trailing-comma', "1", function() {
    return eval("({ a: 1, })").a;
});
probe('vertical-tab-escape', "11", function() {
    return eval("'\\v'").charCodeAt(0);
});
probe('u2028-in-string', "8232", function() {
    return eval("'" + String.fromCharCode(0x2028) + "'").charCodeAt(0);
});
probe('keyword-property-dot', "1", function() {
    return eval("({ 'class': 1 }).class");
});
probe('keyword-property-key', "1", function() {
    return eval("({ class: 1 })['class']");
});
probe('slash-in-regex-class', "true", function() {
    return eval("/[/]/").test("/");
});
probe('string-index', "b", function() {
    return "abc"[1];
});
probe('getter-literal', "1", function() {
    return eval("({ get x() { return 1; } })").x;
});
probe('conditional-compilation-comment', "undefined", function() {
    return eval("(function() { /*@cc_on var hidden = 1; @*/ return typeof hidden; })()");
});
probe('conditional-compilation-line', "1", function() {
    return eval("(function() { var shown = 1; /*@cc_on @*/ //@ shown = 2;\n return shown; })()");
});
probe('use-strict-this', "undefined", function() {
    return typeof eval("(function() { 'use strict'; return this; })()");
});
probe('undefined-writable', "undefined", function() {
    return eval("(function() { var saved = undefined; undefined = 1; var now = typeof undefined; undefined = saved; return now; })()");
});

// ---- Built-ins the runtime must repair ----
probe('unshift-return', "1", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return [].unshift(9);
});
probe('splice-one-arg', "2,3", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return [1, 2, 3].splice(1).join(",");
});
probe('split-captures', "a,-,b", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return "a-b".split(/(-)/).join(",");
});
probe('split-empty-match', "3", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return "a,,b".split(/,/).length;
});
probe('split-string-empty-piece', "3", function() {
    return "a,,b".split(",").length;
});
probe('split-string-empty-input', "1", function() {
    return "".split(",").length;
});
probe('substr-negative', "c", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return "abc".substr(-1);
});

// ---- Annex B members JScript has, which the runtime repairs or states ----
probe('html-method-case', '<a name="&quot;">x</a>', function() {
    return "x".anchor('"');
});
probe('getYear-after-1999', "109", function() {
    return new Date(2009, 0, 1).getYear();
});
probe('toUTCString-format', "Thu, 01 Jan 1970 00:00:00 GMT", function() {
    return new Date(0).toUTCString();
});
probe('toGMTString-identity', "true", function() {
    return Date.prototype.toGMTString === Date.prototype.toUTCString;
});
probe('compile-unsupported', "true", function() {
    var regex = /a/;

    regex.compile("(?<=x)b");

    return regex.test("xb");
});
// A function's own caller and arguments are read-only (assignment does
// nothing), so they cannot be replaced with the throwing accessors the spec
// gives strict functions (CONTRACT.md D32).
probe('function-caller-readonly', "true", function() {
    var marker = {};

    function f() { /* INTENTIONALLY LEFT BLANK */ }

    f.caller = marker;

    return f.caller === marker;
});
probe('parseInt-leading-zero', "8", function() {
    // style: allow H-QUIRK-1 (the probe measures this quirk)
    return parseInt("08");
});
// Given one argument, Math.max and Math.min return it as it came: a string stays
// a string, so Math.max("5") + 1 is "51".
probe('math-max-one-argument', "number", function() {
    return typeof Math.max("5");
});
// The spec converts every argument before comparing any; JScript stops at the
// first NaN.
probe('math-max-nan', "2", function() {
    var calls = 0
        , counted = { valueOf: function() { return ++calls; } };

    Math.max(counted, NaN, counted);

    return calls;
});
// Math.round adds 0.5 and floors, and the addition rounds first.
probe('math-round-below-half', "0", function() {
    return Math.round(0.49999999999999994);
});
probe('math-round-odd-integer', "4503599627370497", function() {
    return Math.round(4503599627370497);
});
probe('toFixed-half', "1", function() {
    return (0.5).toFixed(0);
});
probe('toFixed-small', "0.01", function() {
    return (0.007).toFixed(2);
});
probe('regex-unmatched-group', "undefined", function() {
    return typeof /a(b)?/.exec("a")[1];
});
probe('regex-unmatched-group-replace', "[]", function() {
    return "a".replace(/a(b)?/, function($0, $1, $$, $_) {
        return "[" + ($1 === void null ? "" : "<" + $1 + ">") + "]";
    });
});
probe('regex-quantified-group-reset', "undefined", function() {
    return typeof /(?:(a)|b)+/.exec("ab")[1];
});
probe('regex-empty-lastIndex', "0", function() {
    var pattern = /a*/g;

    pattern.exec("b");

    return pattern.lastIndex;
});
probe('regex-lastIndex-nonglobal', "0", function() {
    var pattern = /a/;

    pattern.exec("ba");

    return pattern.lastIndex;
});
probe('regex-lastIndex-negative', "0", function() {
    var pattern = /a/g;

    pattern.lastIndex = -1;

    var match = pattern.exec("a");

    return match === null ? "null" : match.index;
});
probe('regex-space-class', "true", function() {
    return /\s/.test(String.fromCharCode(0xA0)) && /\s/.test(String.fromCharCode(0xFEFF)) && /\s/.test(String.fromCharCode(0x2028));
});
probe('regex-dot', "false", function() {
    return /./.test("\r") || /./.test(String.fromCharCode(0x2028));
});
probe('regex-empty-class', "true", function() {
    return new RegExp("[^]").test("\n");
});
probe('regex-class-escape-range', "true", function() {
    return new RegExp("[a-\\d]").test("-");
});
probe('regex-annex-c', "true", function() {
    return new RegExp("\\c1").test("\\c1");
});
probe('regex-decimal-escape', "null", function() {
    return String(new RegExp("(a)\\10").exec("aa0"));
});
probe('regex-forward-backref', "a,a", function() {
    return String(new RegExp("\\1(a)").exec("a"));
});
probe('regex-word-dotted-i', "false", function() {
    return /\w/.test(String.fromCharCode(0x130)) || /\b/.test(String.fromCharCode(0x130));
});
probe('regex-icase-dotted-i', "false", function() {
    return /i/i.test(String.fromCharCode(0x130));
});
probe('regex-icase-final-sigma', "true", function() {
    return new RegExp(String.fromCharCode(0x3C3), "i").test(String.fromCharCode(0x3C2));
});
probe('regex-empty-pass', "x", function() {
    return /(?:x*?)?/.exec("x")[0];
});
probe('regex-lookahead-repeat', "a", function() {
    return String(/a(?:(?=c)){2}/.exec("ac"));
});
probe('regex-anchored-repeat', "kb1", function() {
    return String(/(?:\b\w*){2}1/.exec("kb1"));
});
probe('toString-null', "[object Null]", function() {
    return Object.prototype.toString.call(null);
});
probe('Number-binary-string', "1", function() {
    return Number("0b1");
});

// ---- Where eval runs ----
var evalScopeName = 'global';

probe('eval-scope', "global", function() {
    var evalScopeName = 'local';

    return (0, eval)('evalScopeName');
});
probe('function-constructor-scope', "global", function() {
    var evalScopeName = 'local';

    return new Function('return evalScopeName')();
});

// In code eval runs at the top level, `arguments` is a binding of that code: a
// write to it never reaches the global object's property (R-GLOBAL-2).
eval('arguments = 6;');
var evalArgumentsWrite = this.arguments;

probe('eval-arguments-write', "6", function() {
    return evalArgumentsWrite;
});

// eval completes a parenthesized function expression with undefined, as if it
// were a declaration; the compiling Function (section 10) returns it instead.
probe('eval-function-expression', "function", function() {
    return typeof eval('(function() {})');
});

probe('error-to-string', "TypeError: t", function() {
    return String(new TypeError('t'));
});

// ---- COM objects ----
// A call can be an assignment target: it puts a parameterized property
// (baseline keeps this, R-ASSIGN-2). The spec's answer is a ReferenceError.
probe('host-call-assignment', "ReferenceError", function() {
    var dictionary = new ActiveXObject("Scripting.Dictionary");

    try {
        eval("dictionary.Item('a') = 5");
    } catch(error) {
        return error.name;
    }

    return String(dictionary.Item('a'));
});

// A COM method's typeof is 'unknown' (baseline keeps this, CONTRACT.md D28);
// the spec's table gives 'function' for a callable object.
probe('typeof-unknown', "function", function() {
    return typeof new ActiveXObject("Scripting.Dictionary").Item;
});

// ---- What already exists ----
probe('has-JSON', "object", function() { return typeof JSON; }); // style: allow H-ES3-1 (the probe asks whether it exists)
probe('has-Array.isArray', "function", function() { return typeof Array.isArray; }); // style: allow H-ES3-1 (the probe asks whether it exists)
probe('has-indexOf', "function", function() { return typeof [].indexOf; });
probe('has-Date.now', "function", function() { return typeof Date.now; }); // style: allow H-ES3-1 (the probe asks whether it exists)
probe('has-defineProperty', "function", function() { return typeof Object.defineProperty; }); // style: allow H-ES3-1 (the probe asks whether it exists)

results: for(var index = 0; index < results.length; ++index)
    WScript.Echo(results[index]);
