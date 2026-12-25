/**
 * @file run.js runs a modern JavaScript file on Windows Script Host:
 *
 *     cscript //nologo run.js hello.js
 *
 * Keep it next to xscript.js and baseline.js; xscript.js does the work,
 * and `xscript hello.js` does the same with less typing.
 * The file runs as a module,
 * so it can import other files and use `await` at its top level.
 * A file that compiling made runs at JScript's own speed;
 * any other file is interpreted.
 * An error nothing catches is printed, and the run ends with exit code 1,
 * so a batch file or a scheduled task can tell that it failed.
 *
 * For experienced developers:
 * it sets XSCRIPT_ENTRY, then evaluates xscript.js, which describes the rest.
 */

var XSCRIPT_ENTRY = "run";

// At the top level, so that what xscript.js loads becomes global (see xscript.js).
eval(new ActiveXObject("Scripting.FileSystemObject").OpenTextFile(WScript.ScriptFullName.replace(/[^\\]+$/, "xscript.js")).ReadAll());
