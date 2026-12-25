/**
 * @file run.js runs a modern JavaScript file on Windows Script Host:
 *
 *     cscript //nologo run.js hello.js
 *
 * Keep it next to baseline.js.
 * The file runs as a module,
 * so it can import other files and use `await` at its top level.
 * A file that compile.js made runs at JScript's own speed;
 * any other file is interpreted.
 * An error nothing catches is printed, and the run ends with exit code 1,
 * so a batch file or a scheduled task can tell that it failed.
 *
 * For experienced developers:
 * a compiled file is recognized by the hash in its header,
 * and runs natively through `baseline.importModule`.
 * Any other file runs through `baseline.eval` with its own path,
 * which its relative imports and `import.meta.url` resolve against.
 * The errors counted are the file's own, those from its promise callbacks and timers
 * (`baseline.uncaughtErrors`), and a rejected promise as its last value,
 * such as an `async main()` that failed or a top-level `await` that threw.
 * Another rejection that nothing handles is not seen:
 * the runtime does not track handlers.
 */

var fileSystem = new ActiveXObject("Scripting.FileSystemObject")
    , here       = fileSystem.GetParentFolderName(WScript.ScriptFullName);

// This must stay at the top level of the script, not inside a function:
// only there does eval make baseline a global,
// since JScript runs eval in its caller's scope.
eval(fileSystem.OpenTextFile(here + "\\baseline.js").ReadAll());

var runFile   = fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0))
    , runSource = baseline.loader(runFile)
    , consoles  = here + "\\console";

// Windows Script Host has no console.
// A file that uses one without importing it gets the one in the console folder:
// the copy compile.js made, which starts faster,
// or else the source, interpreted.
// The test is for the bare word, since compiled code reads `console` into a temporary
// before it reads `log` from it.
if(/\bconsole\b/.test(runSource) && !/console\.esx\.js/.test(runSource) && fileSystem.FileExists(consoles + "\\console.esx.js")) {
    if(fileSystem.FileExists(consoles + "\\dist\\console.esx.js"))
        baseline.importModule(consoles + "\\dist\\console.esx.js");
    else
        baseline.eval("import './console.esx.js';", { use: ['module'], path: consoles + "\\run.js" });
}

var runResult
    , runState
    , runFailed = false;

/**
 * Prints an error nothing caught, as the runtime prints one from a timer,
 * and marks the run as failed.
 *
 * @param {*} error - what was thrown, or a rejected promise's reason
 */
function reportUncaught(error /*:any*/) /*:void*/ {
    var text = "Uncaught " + (error != null && error.name != null ? error.name + ": " + error.message : String(error));

    runFailed = true;

    // wscript has no standard error stream.
    try {
        WScript.StdErr.WriteLine(text);
    } catch(noStream) {
        WScript.Echo(text);
    }
}

// A compiled file starts with baseline's header;
// importModule checks its hash and runs it natively.
// Then the timers and promise callbacks the file left waiting run.
try {
    if(/^\/\* @baseline [0-9a-f]{16} /.test(runSource))
        runResult = baseline.importModule(runFile);
    else
        runResult = baseline.eval(runSource, { use: ['module'], path: runFile });

    baseline.drain();
} catch(runError) {
    reportUncaught(runError);
}

// A last value that is a promise, and ended rejected, was never handled.
runState = baseline.promiseState(runResult);

if(runState != null && runState.state === 'rejected')
    reportUncaught(runState.value);

// cscript itself exits with 0 even after an error.
if(runFailed || baseline.uncaughtErrors() > 0)
    WScript.Quit(1);
