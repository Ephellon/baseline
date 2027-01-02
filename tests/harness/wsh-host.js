// wsh-host.js
// Runs one fixture under JScript, through a given build of baseline.
//
// Usage: cscript //nologo //T:30 wsh-host.js MODE BASELINE PRELOADS FIXTURE
//   MODE      compiled — run baseline(source).output
//             eval     — run baseline.eval(source)
//             check    — compile only, then confirm JScript can parse the output
//             print    — print the compiled output (for debugging)
//   BASELINE  path of the baseline build to test
//   PRELOADS  ';'-separated scripts loaded before baseline, or '-' for none
//   FIXTURE   path of the .esx.js file
//
// BL_OUTPUT_FORMAT, when set (run.js --format), is passed to baseline() as the
// outputFormat option.
//
// Prints one line per log() call, then '@@done'. Instead of '@@done' it prints:
//   @@compile-error NAME: MESSAGE   baseline threw while compiling
//   @@uncaught NAME                 the program threw and nothing caught it
//   @@no-eval                       this build has no baseline.eval
//   @@parse-error MESSAGE           JScript cannot parse the compiled output
//
// Everything below runs as global code on purpose: eval called from global code
// evaluates in the global scope, so preloads and baseline define real globals.

var hostArguments = WScript.Arguments
    , hostMode     = hostArguments.Item(0)
    , hostBaseline = hostArguments.Item(1)
    , hostPreloads = hostArguments.Item(2) === '-' ? [] : hostArguments.Item(2).split(';')
    , hostFixture  = hostArguments.Item(3)
    , hostFolder   = WScript.ScriptFullName.replace(/[\\\/][^\\\/]*$/, '')
    , hostCode     = ''
    , hostResult   = void null
    , hostFormat   = new ActiveXObject("WScript.Shell").Environment("Process")("BL_OUTPUT_FORMAT");

/*
 * readText
 * Reads a whole file as UTF-8. FileSystemObject would read it in the ANSI code
 * page and corrupt non-ASCII text, so ADODB.Stream is used instead.
 */
function readText(path /*:string*/) /*:string*/ {
    var stream = new ActiveXObject("ADODB.Stream")
        , text;

    stream.Type    = 2;    // adTypeText
    stream.Charset = "utf-8";
    stream.Open();
    stream.LoadFromFile(path);
    text = stream.ReadText();
    stream.Close();

    return text;
}

/*
 * ascii
 * Escapes everything outside printable ASCII, so messages survive the console.
 */
function ascii(text /*:string*/) /*:string*/ {
    return hostString(text).replace(/[^\x20-\x7E]/g, function($0, $$, $_) {
        return '\\u' + ('0000' + $0.charCodeAt(0).toString(16).toUpperCase()).slice(-4);
    });
}

/*
 * errorName
 * The observable part of a thrown value: its constructor name, or its type.
 */
function errorName(error /*:any*/) /*:string*/ {
    return (error != null && typeof error.name == 'string')
        ? error.name
        : typeof error;
}

eval(readText(hostFolder + '\\describe.js'));

var log = makeLog(function(line /*:string*/) {
    WScript.Echo(line);
});

hostCode = readText(hostFixture);

// The directives are read before anything is loaded, so the host's own string
// and regex calls stay JScript's rather than the build's
// (tests/tools/coverage.js counts the build's calls).
var hostHead      = hostCode.split('\n').slice(0, 5).join('\n')
    , hostWrapped = /^\/\/ @wrapped/m.test(hostHead);

// A `// @module` fixture runs as a Module from its own path, so its relative
// imports resolve beside it: compiled through the runtime's loader, or
// interpreted with the path passed along.
var hostModule = /^\/\/ @module/m.test(hostHead);

host_preloads: for(var hostIndex = 0; hostIndex < hostPreloads.length; ++hostIndex)
    eval(readText(hostPreloads[hostIndex]));

// JScript's own Function, which checks that compiled output parses, and its
// own String: baseline replaces both globals.
var hostNativeFunction = Function
    , hostString         = String;

eval(readText(hostBaseline));

// A fixture's output is what it logs: the compiler's warnings (CONTRACT.md §3),
// which go to the standard error, are not part of it. An older build has no
// baseline.warn to replace.
if(typeof baseline.warn == 'function')
    baseline.warn = function() { /* INTENTIONALLY LEFT BLANK */ };

if(hostMode === 'eval') {
    if(typeof baseline.eval != 'function') {
        WScript.Echo('@@no-eval');
        WScript.Quit(0);
    }

    try {
        if(hostModule)
            baseline.eval(hostCode, { use: ['module'], path: hostFixture });
        else
            baseline.eval(hostCode);
    } catch(hostError) {
        WScript.Echo('@@uncaught ' + errorName(hostError));
        WScript.Quit(0);
    }
} else if(hostModule && hostMode === 'compiled') {
    try {
        baseline.importModule(hostFixture);
    } catch(hostImportError) {
        WScript.Echo('@@uncaught ' + errorName(hostImportError));
        WScript.Quit(0);
    }
} else {
    try {
        hostResult = hostFormat ? baseline(hostCode, { outputFormat: hostFormat, path: hostFixture }) : baseline(hostCode, { path: hostFixture });
        hostCode   = hostString(hostResult.output != null ? hostResult.output : hostResult);
    } catch(hostCompileError) {
        WScript.Echo('@@compile-error ' + errorName(hostCompileError) + ': ' + ascii(hostCompileError.message || hostCompileError.description || hostCompileError));
        WScript.Quit(0);
    }

    if(hostMode === 'print') {
        WScript.Echo(ascii(hostCode));
        WScript.Quit(0);
    }

    // Output JScript cannot parse is a compiler fault, not a runtime error of the program.
    try {
        new hostNativeFunction(hostCode);
    } catch(hostParseError) {
        WScript.Echo('@@parse-error ' + ascii(hostParseError.message || hostParseError.description));
        WScript.Quit(0);
    }

    if(hostMode === 'check') {
        WScript.Echo('@@done');
        WScript.Quit(0);
    }

    // A `// @wrapped` fixture's output is evaluated inside a function, as a host
    // as a REPL helper or script loader might, so its declarations are that function's
    // unless "use globals" makes them global.
    try {
        if(hostWrapped)
            (function() { eval(hostCode); })();
        else
            eval(hostCode);
    } catch(hostRunError) {
        WScript.Echo('@@uncaught ' + errorName(hostRunError));
        WScript.Quit(0);
    }
}

// The new runtime exposes its event loop; the Nov 26 build drains timers in its own footer.
if(typeof baseline.drain == 'function')
    baseline.drain();

WScript.Echo('@@done');
