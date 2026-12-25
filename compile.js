/**
 * @file compile.js compiles modern JavaScript ahead of time,
 * so it runs at JScript's own speed:
 *
 *     cscript //nologo compile.js app           every .js file in app, into app\dist
 *     cscript //nologo compile.js app\main.js   one file, into app\dist
 *
 * Keep it next to xscript.js and baseline.js; xscript.js does the work,
 * and `xscript //C app` does the same with less typing.
 * Each file keeps its name,
 * so imports between the compiled files still find each other.
 * Run the result with run.js:
 *
 *     cscript //nologo run.js app\dist\main.js
 *
 * Compile again after changing a file, and after updating baseline.js.
 *
 * For experienced developers:
 * it sets XSCRIPT_ENTRY, then evaluates xscript.js, which describes the rest.
 * Compiled code calls into the runtime that compiled it, and a newer one may differ;
 * the hash in the header only tells that a compiled file is unchanged.
 */

var XSCRIPT_ENTRY = "compile";

// At the top level, so that what xscript.js loads becomes global (see xscript.js).
eval(new ActiveXObject("Scripting.FileSystemObject").OpenTextFile(WScript.ScriptFullName.replace(/[^\\]+$/, "xscript.js")).ReadAll());
