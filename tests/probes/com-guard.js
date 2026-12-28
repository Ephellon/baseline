// com-guard.js
// Follow-up to accessor-cost.js: COM members report typeof "unknown", and
// `instanceof` on them throws. This finds a guard for the accessor check that
// never touches a COM value beyond reading it and asking typeof.
//
// Run: cscript //nologo tests\probes\com-guard.js [iterations]

var ITERATIONS = WScript.Arguments.length > 0
    ? +WScript.Arguments.Item(0)
    : 200000;

function Accessor(get /*:?function*/, set /*:?function*/) {
    this.get = get;
    this.set = set;
}

/*
 * attempt
 * Runs one check and prints its result or the error it raised.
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
 * isMarker
 * The proposed guard: only objects can be markers, and COM members report
 * "unknown", so instanceof is reached only for ordinary objects and COM objects.
 */
function isMarker(t /*:any*/) /*:boolean*/ {
    return typeof t == 'object' && t !== null && t instanceof Accessor;
}

var fso = new ActiveXObject("Scripting.FileSystemObject");
var shell = new ActiveXObject("WScript.Shell");

attempt('assign COM method to var', function() {
    var t = fso.GetTempName;
    return "ok";
});
attempt('typeof after assign', function() {
    var t = fso.GetTempName;
    return typeof t;
});
attempt('compare COM method to null', function() {
    var t = fso.GetTempName;
    return t === null;
});
attempt('fso instanceof Accessor', function() { return fso instanceof Accessor; });
attempt('shell.Environment instanceof Accessor', function() { return shell.Environment instanceof Accessor; });
attempt('WScript.Arguments instanceof Accessor', function() { return WScript.Arguments instanceof Accessor; });
attempt('WScript instanceof Accessor', function() { return WScript instanceof Accessor; });
attempt('isMarker(WScript.Echo)', function() { return isMarker(WScript.Echo); });
attempt('isMarker(fso.GetTempName)', function() { return isMarker(fso.GetTempName); });
attempt('isMarker(fso)', function() { return isMarker(fso); });
attempt('isMarker(new Accessor)', function() { return isMarker(new Accessor(null, null)); });
attempt('guarded call WScript.Echo', function() {
    var o = WScript
        , t;

    if(true
        && typeof (t = o.Echo) == 'object'
        && t !== null
        && t instanceof Accessor
    )
        return "marker";

    o.Echo("  (guarded echo)");

    return "ok";
});
attempt('guarded read fso.Drives.Count', function() {
    var o = fso.Drives
        , t;

    return (typeof (t = o.Count) == 'object' && t !== null && t instanceof Accessor) ? "marker" : o.Count;
});

/*
 * time
 * Runs body once and returns the elapsed milliseconds.
 */
function time(body /*:function*/) /*:number*/ {
    var start = new Date;

    body();

    return new Date - start;
}

var plain = { x: 1, m: function() { return 1; } };
var sink = 0;

var plainRead = time(function() {
    counting: for(var i = 0, o = plain; i < ITERATIONS; ++i)
        sink += o.x;
});
var guardedRead = time(function() {
    counting: for(var i = 0, o = plain, t; i < ITERATIONS; ++i)
        sink += (typeof (t = o.x) == 'object' && t !== null && t instanceof Accessor) ? t.get.call(o) : t;
});
var objectRead = time(function() {
    counting: for(var i = 0, o = { x: {} }, t; i < ITERATIONS; ++i)
        sink += (typeof (t = o.x) == 'object' && t !== null && t instanceof Accessor) ? 1 : 0;
});

WScript.Echo("iterations | " + ITERATIONS);
WScript.Echo("read: plain o.x | " + plainRead + "ms | 1.00x");
WScript.Echo("read: typeof-guarded check (number value) | " + guardedRead + "ms | " + (guardedRead / plainRead).toFixed(2) + "x");
WScript.Echo("read: typeof-guarded check (object value) | " + objectRead + "ms | " + (objectRead / plainRead).toFixed(2) + "x");

// ---- Per-object guard: host objects are not instances of Object ----
/*
 * isHost
 * True for COM/host objects, which must bypass the accessor check entirely.
 * Ordinary objects, functions and primitives return false.
 */
function isHost(t /*:any*/) /*:boolean*/ {
    return typeof t == 'object' && t !== null && !(t instanceof Object);
}

attempt('fso instanceof Object', function() { return fso instanceof Object; });
attempt('WScript instanceof Object', function() { return WScript instanceof Object; });
attempt('WScript.Arguments instanceof Object', function() { return WScript.Arguments instanceof Object; });
attempt('shell.Environment instanceof Object', function() { return shell.Environment instanceof Object; });
attempt('fso.Drives instanceof Object', function() { return fso.Drives instanceof Object; });
attempt('new ActiveXObject("Scripting.Dictionary") instanceof Object', function() { return new ActiveXObject("Scripting.Dictionary") instanceof Object; });
attempt('isHost({})', function() { return isHost({}); });
attempt('isHost([])', function() { return isHost([]); });
attempt('isHost(function() {})', function() { return isHost(function() { /* INTENTIONALLY LEFT BLANK */ }); });
attempt('isHost(new Date)', function() { return isHost(new Date); });
attempt('isHost(/x/)', function() { return isHost(/x/); });
attempt('isHost(Math)', function() { return isHost(Math); });
attempt('isHost(this)', function() { return isHost(this); });
attempt('per-object guarded call WScript.Echo', function() {
    var t1, t2;

    if(isHost(t1 = WScript)) {
        t1.Echo("  (host path echo)");

        return "host path";
    }

    return (t2 = t1.Echo) instanceof Accessor ? "marker" : "native path";
});

var hostRead = time(function() {
    counting: for(var i = 0, o = plain, t1, t2; i < ITERATIONS; ++i)
        sink += (typeof (t1 = o) == 'object' && t1 !== null && !(t1 instanceof Object))
            ? t1.x
            : ((t2 = t1.x) instanceof Accessor ? t2.get.call(t1) : t2);
});

WScript.Echo("read: per-object guard + check | " + hostRead + "ms | " + (hostRead / plainRead).toFixed(2) + "x");

// ---- Cheapest guard: one instanceof Object (primitives and host objects take the native path) ----
var cheapRead = time(function() {
    counting: for(var i = 0, o = plain, t1, t2; i < ITERATIONS; ++i)
        sink += (t1 = o) instanceof Object
            ? ((t2 = t1.x) instanceof Accessor ? t2.get.call(t1) : t2)
            : t1.x;
});
var cheapCall = time(function() {
    counting: for(var i = 0, o = plain, t1, t2; i < ITERATIONS; ++i)
        sink += (t1 = o) instanceof Object
            ? ((t2 = t1.m) instanceof Accessor ? t2.get.call(t1).call(t1) : t1.m())
            : t1.m();
});
var plainCall = time(function() {
    counting: for(var i = 0, o = plain; i < ITERATIONS; ++i)
        sink += o.m();
});

WScript.Echo("read: instanceof-Object guard + check | " + cheapRead + "ms | " + (cheapRead / plainRead).toFixed(2) + "x");
WScript.Echo("call: plain o.m() | " + plainCall + "ms | 1.00x");
WScript.Echo("call: instanceof-Object guard + check | " + cheapCall + "ms | " + (cheapCall / plainCall).toFixed(2) + "x");
