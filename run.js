// run.js
// Runs a modern JavaScript file on Windows Script Host:
//
//   cscript //nologo run.js hello.js
//
// Keep it next to baseline.js. The file runs as a module, so it can import other
// files and use await at its top level. A file compile.js made runs at JScript's
// own speed; any other file is interpreted.

var fileSystem = new ActiveXObject("Scripting.FileSystemObject")
    , here       = fileSystem.GetParentFolderName(WScript.ScriptFullName);

// This must stay at the top level of the script, not inside a function: only
// there does eval make baseline a global (JScript runs eval in its caller's scope).
eval(fileSystem.OpenTextFile(here + "\\baseline.js").ReadAll());

var runFile   = fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0))
    , runSource = baseline.loader(runFile)
    , consoles  = here + "\\console";

// Windows Script Host has no console. A file that uses one without importing it
// gets the one in the console folder: the copy compile.js made, which starts
// faster, or else the source, interpreted.
if(/\bconsole\s*\./.test(runSource) && !/console\.esx\.js/.test(runSource) && fileSystem.FileExists(consoles + "\\console.esx.js")) {
    if(fileSystem.FileExists(consoles + "\\dist\\console.esx.js"))
        baseline.importModule(consoles + "\\dist\\console.esx.js");
    else
        baseline.eval("import './console.esx.js';", { use: ['module'], path: consoles + "\\run.js" });
}

// A compiled file starts with baseline's header; importModule checks its hash and
// runs it natively.
if(/^\/\* @baseline [0-9a-f]{16} /.test(runSource))
    baseline.importModule(runFile);
else
    baseline.eval(runSource, { use: ['module'], path: runFile });

// Run the timers and promise callbacks the file left waiting.
baseline.drain();
