/**
 * @file compile.js compiles modern JavaScript ahead of time,
 * so it runs at JScript's own speed:
 *
 *     cscript //nologo compile.js app           every .js file in app, into app\dist
 *     cscript //nologo compile.js app\main.js   one file, into app\dist
 *
 * Keep it next to baseline.js.
 * Each file keeps its name,
 * so imports between the compiled files still find each other.
 * Run the result with run.js:
 *
 *     cscript //nologo run.js app\dist\main.js
 *
 * Compile again after changing a file, and after updating baseline.js.
 *
 * For experienced developers:
 * compiled code calls into the runtime that compiled it, and a newer one may differ;
 * the hash in the header only tells that a compiled file is unchanged.
 */

var fileSystem = new ActiveXObject("Scripting.FileSystemObject")
    , here       = fileSystem.GetParentFolderName(WScript.ScriptFullName);

// At the top level, so baseline becomes a global (see run.js).
eval(fileSystem.OpenTextFile(here + "\\baseline.js").ReadAll());

/**
 * Compiles one file, as a module, into a folder.
 * The compiled copy keeps the file's name, and is written as UTF-8.
 *
 * @param {string} path   - the file to compile
 * @param {string} folder - where the compiled copy goes
 */
function compileFile(path /*:string*/, folder /*:string*/) /*:void*/ {
    var output = baseline(baseline.loader(path), { use: ['module'], path: path }).output
        , stream = new ActiveXObject("ADODB.Stream");

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(output);
    stream.SaveToFile(folder + "\\" + fileSystem.GetFileName(path), 2);
    stream.Close();

    WScript.Echo("compiled " + path);
}

var target = fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0))
    , isFolder = fileSystem.FolderExists(target)
    , source   = isFolder ? target : fileSystem.GetParentFolderName(target)
    , dist     = source + "\\dist";

if(!fileSystem.FolderExists(dist))
    fileSystem.CreateFolder(dist);

if(isFolder) {
    compiling: for(var files = new Enumerator(fileSystem.GetFolder(source).Files); !files.atEnd(); files.moveNext())
        if(/\.js$/i.test(files.item().Name))
            compileFile(files.item().Path, dist);
} else {
    compileFile(target, dist);
}
