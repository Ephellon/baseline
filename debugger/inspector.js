/**
 * @file inspector.js runs the inspector window of `xscript //debugger FILE`:
 *
 *     powershell -NoProfile -File keys.ps1 | cscript //nologo inspector.js SESSION
 *
 * xscript starts it so, in a window of its own; it is not meant to be run by
 * hand. It loads baseline.js, makes a compiled copy of the inspector and the
 * modules it imports (once for each version of them), and runs that copy at
 * JScript's own speed: interpreted, each key would take a sixth of a second
 * to draw.
 */

var inspectorFiles   = new ActiveXObject("Scripting.FileSystemObject")
    , inspectorShell = new ActiveXObject("WScript.Shell")
    , inspectorHere  = inspectorFiles.GetParentFolderName(WScript.ScriptFullName)
    , inspectorRoot  = inspectorFiles.GetParentFolderName(inspectorHere);

// At the top level, so that baseline becomes a global (JScript's eval runs in
// its caller's scope).
eval(inspectorFiles.OpenTextFile(inspectorRoot + "\\baseline.js").ReadAll());

// The modules the window runs, from the folder above this one.
var INSPECTOR_MODULES = ["debugger\\window.esx.js", "debugger\\inspector.esx.js", "debugger\\channel.esx.js", "console\\ansi.esx.js", "highlight\\highlight.esx.js"];

/*
 * fingerprint
 * A short name for what the copy is made from: baseline.js and each module, by
 * size and time (FNV-1a over that text).
 */
function fingerprint() /*:string*/ {
    var text = []
        , hash = 0x811C9DC5
        , index, file;

    inspector_modules: for(index = -1; index < INSPECTOR_MODULES.length; ++index) {
        file = inspectorFiles.GetFile(inspectorRoot + "\\" + (index < 0 ? "baseline.js" : INSPECTOR_MODULES[index]));
        text.push(file.Size + "@" + new Date(file.DateLastModified).getTime());
    }

    text = text.join("|");

    characters: for(index = 0; index < text.length; ++index) {
        hash ^= text.charCodeAt(index);
        hash = (hash * 0x01000193) >>> 0;
    }

    return ("0000000" + hash.toString(16)).slice(-8);
}

/*
 * makeFolders
 * A folder and the ones above it.
 */
function makeFolders(path /*:string*/) /*:void*/ {
    if(!inspectorFiles.FolderExists(path)) {
        makeFolders(inspectorFiles.GetParentFolderName(path));
        inspectorFiles.CreateFolder(path);
    }
}

/*
 * writeUtf8
 * A whole file of text, as UTF-8.
 */
function writeUtf8(path /*:string*/, text /*:string*/) /*:void*/ {
    var stream = new ActiveXObject("ADODB.Stream");

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(text);
    stream.SaveToFile(path, 2);
    stream.Close();
}

// How long a copy no window has used is kept, and a half-made one (a window
// that failed while making it), in ms.
var INSPECTOR_UNUSED = 7 * 24 * 60 * 60 * 1000
    , INSPECTOR_DRAFT = 60 * 60 * 1000;

/*
 * sweepCopies
 * Deletes the copies beside this one that no window has used for a week, and
 * the drafts an hour old. Each copy notes its last use in a file `used`; one
 * without goes by its folder's date. Copies of other versions in use (another
 * checkout of baseline) stay.
 */
function sweepCopies(base /*:string*/, place /*:string*/) /*:void*/ {
    var now = new Date().getTime()
        , folders = new Enumerator(inspectorFiles.GetFolder(base).SubFolders)
        , folder, used;

    looping: for(; !folders.atEnd(); folders.moveNext()) {
        folder = folders.item();

        if(folder.Path.toLowerCase() === place.toLowerCase())
            continue looping;

        try {
            if(/\.tmp$/i.test(folder.Name))
                used = new Date(folder.DateLastModified).getTime() + INSPECTOR_DRAFT;
            else if(inspectorFiles.FileExists(folder.Path + "\\used"))
                used = new Date(inspectorFiles.GetFile(folder.Path + "\\used").DateLastModified).getTime() + INSPECTOR_UNUSED;
            else
                used = new Date(folder.DateLastModified).getTime() + INSPECTOR_UNUSED;

            if(used < now)
                inspectorFiles.DeleteFolder(folder.Path, true);
        } catch(error) {
            // A file still open, or another window sweeping too: left for later.
            /* INTENTIONALLY LEFT BLANK */
        }
    }
}

/*
 * compiledCopy
 * The compiled window.esx.js, made first if need be: each module compiled into
 * a folder of its own name under %LOCALAPPDATA%\baseline\debugger, its folders
 * keeping their places so that the modules' relative imports find each other.
 * The copy is made beside its place and moved in when whole; its use is noted,
 * and stale copies beside it are swept.
 */
function compiledCopy() /*:string*/ {
    var base  = inspectorShell.ExpandEnvironmentStrings("%LOCALAPPDATA%") + "\\baseline\\debugger"
        , place = base + "\\" + fingerprint()
        , draft = place + "-" + new Date().getTime() + ".tmp";

    if(!inspectorFiles.FileExists(place + "\\debugger\\window.esx.js"))
        makeCopy(place, draft);

    try {
        inspectorFiles.CreateTextFile(place + "\\used", true).Close();
        sweepCopies(base, place);
    } catch(error) {
        // The cache can't be written to: the copy still runs.
        /* INTENTIONALLY LEFT BLANK */
    }

    return place + "\\debugger\\window.esx.js";
}

/*
 * makeCopy
 * Compiles the modules into a draft folder, then moves it into place.
 */
function makeCopy(place /*:string*/, draft /*:string*/) /*:void*/ {
    var index, source, target;

    WScript.StdOut.Write("Preparing the inspector (once for each version of it)...");

    inspector_modules: for(index = 0; index < INSPECTOR_MODULES.length; ++index) {
        source = inspectorRoot + "\\" + INSPECTOR_MODULES[index];
        target = draft + "\\" + INSPECTOR_MODULES[index];
        makeFolders(inspectorFiles.GetParentFolderName(target));
        writeUtf8(target, String(baseline(baseline.loader(source), { use: ["module"], path: source, output: target })));
    }

    try {
        inspectorFiles.MoveFolder(draft, place);
    } catch(error) {
        // Another window made the same copy meanwhile.
        inspectorFiles.DeleteFolder(draft, true);
    }
}

try {
    baseline.get(baseline.importModule(compiledCopy()), "runWindow")(WScript.Arguments.Item(0));
} catch(failure) {
    // The window closes when this ends, so the error waits for Ctrl+Q, which also
    // stops keys.ps1.
    WScript.StdOut.Write("\u001b[0m\u001b[?25h\u001b[?1049l\r\nThe inspector failed: " + (failure && failure.message !== void null ? failure.message : failure) + "\r\nPress Ctrl+Q to close this window.");

    while(!WScript.StdIn.AtEndOfStream && WScript.StdIn.ReadLine() !== "Ctrl+Q")
        /* INTENTIONALLY LEFT BLANK */;
}
