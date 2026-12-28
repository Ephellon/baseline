// accessor-cost.js
// Two questions for the accessor layer (`baseline.getter` / `baseline.setter`):
//   1. Can the inline check run on COM objects without breaking or invoking anything?
//   2. What does the check cost compared with a plain property read?
//
// Run: cscript //nologo tests\probes\accessor-cost.js [iterations]

var ITERATIONS = WScript.Arguments.length > 0
    ? +WScript.Arguments.Item(0)
    : 200000;

// Accessor is the marker stored under a key when a getter or setter is defined.
function Accessor(get /*:?function*/, set /*:?function*/) {
    this.get = get;
    this.set = set;
}

/*
 * getter
 * The helper form of the check: returns o[k], calling the accessor if the
 * nearest property named k is an Accessor marker.
 */
function getter(o /*:object*/, k /*:string*/) /*:any*/ {
    var v = o[k];

    return v instanceof Accessor
        ? v.get.call(o)
        : v;
}

/*
 * attempt
 * Runs one COM check and prints its result or the error it raised.
 */
function attempt(name /*:string*/, check /*:function*/) /*:void*/ {
    var result;

    try {
        result = String(check());
    } catch(error) {
        result = "throws: " + (error.description || error.message || error);
    }

    WScript.Echo(name + " | " + result);
}

/*
 * time
 * Runs body ITERATIONS times and returns the elapsed milliseconds.
 */
function time(body /*:function*/) /*:number*/ {
    var start = new Date;

    body();

    return new Date - start;
}

// ---- 1. COM objects under the check ----
var fso = new ActiveXObject("Scripting.FileSystemObject");
var shell = new ActiveXObject("WScript.Shell");

WScript.Echo("engine | JScript " + [ScriptEngineMajorVersion(), ScriptEngineMinorVersion(), ScriptEngineBuildVersion()].join("."));
attempt('typeof WScript.Echo', function() { return typeof WScript.Echo; });
attempt('typeof WScript.Echo.call', function() { return typeof WScript.Echo.call; });
attempt('WScript.Echo.call(...)', function() {
    WScript.Echo.call(WScript, "  (echo via .call)");
    return "ok";
});
attempt('detached WScript.Echo', function() {
    var echo = WScript.Echo;
    echo("  (echo detached)");
    return "ok";
});
attempt('WScript.Echo instanceof Accessor', function() { return WScript.Echo instanceof Accessor; });
attempt('typeof fso.GetTempName', function() { return typeof fso.GetTempName; });
attempt('fso.GetTempName instanceof Accessor', function() { return fso.GetTempName instanceof Accessor; });
attempt('read-then-call fso.GetTempName', function() {
    var t = fso.GetTempName;

    return (t instanceof Accessor) ? "marker" : fso.GetTempName().length > 0;
});
attempt('typeof WScript.Arguments.Count', function() { return typeof WScript.Arguments.Count; });
attempt('WScript.Arguments.Count instanceof Accessor', function() { return WScript.Arguments.Count instanceof Accessor; });
attempt('typeof shell.Environment', function() { return typeof shell.Environment; });
attempt('fso.missing', function() { return fso.missingMember; });
attempt('fso["GetTempName"]', function() { return typeof fso["GetTempName"]; });

// ---- 2. Cost of the check ----
var plain = { x: 1, m: function() { return 1; } };
var guarded = {};
var sink = 0;

guarded.x = 1;
guarded.m = plain.m;

var baselineRead = time(function() {
    counting: for(var i = 0, o = plain; i < ITERATIONS; ++i)
        sink += o.x;
});
var inlineRead = time(function() {
    counting: for(var i = 0, o = plain, t; i < ITERATIONS; ++i)
        sink += (t = o.x) instanceof Accessor ? t.get.call(o) : t;
});
var helperRead = time(function() {
    counting: for(var i = 0, o = plain; i < ITERATIONS; ++i)
        sink += getter(o, 'x');
});
var baselineCall = time(function() {
    counting: for(var i = 0, o = plain; i < ITERATIONS; ++i)
        sink += o.m();
});
var inlineCall = time(function() {
    counting: for(var i = 0, o = plain, t; i < ITERATIONS; ++i)
        sink += (t = o.m) instanceof Accessor ? t.get.call(o).call(o) : o.m();
});

/*
 * report
 * Prints one timing next to its ratio against the plain form.
 */
function report(name /*:string*/, ms /*:number*/, against /*:number*/) /*:void*/ {
    WScript.Echo([name, ms + "ms", (against > 0 ? (ms / against).toFixed(2) + "x" : "n/a")].join(" | "));
}

WScript.Echo("iterations | " + ITERATIONS);
report('read: plain o.x', baselineRead, baselineRead);
report('read: inline check', inlineRead, baselineRead);
report('read: getter(o, k)', helperRead, baselineRead);
report('call: plain o.m()', baselineCall, baselineCall);
report('call: inline check', inlineCall, baselineCall);
