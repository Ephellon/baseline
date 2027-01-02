/**
 * @file xscript.js runs or compiles a modern JavaScript file on Windows Script Host.
 * Call it through xscript.bat, which takes cscript's switches as well as its own:
 *
 *     xscript hello.js [arguments]    runs it
 *     xscript //Cache hello.js        runs it compiled, keeping the copy for later runs (see cachedCopy)
 *     xscript //C app                 compiles every .js file in app, into app\dist
 *     xscript //C //R app\main.js     compiles one file, then runs the compiled copy
 *     xscript //Job:main tools.wsf    runs a job of a Windows Script File (see runWsf)
 *     xscript //C:wsc NaCl\tools.js   compiles a module into a Windows Script Component (see compileComponent)
 *     xscript //highlight hello.js    prints it with its syntax in color (see highlightFile);
 *                                     //highlight:lines numbers its lines too
 *     xscript //debugger hello.js     runs it stopping before its first statement, with the
 *                                     inspector in a window of its own (see debugTarget)
 *     xscript //repl                  reads code from the console an entry at a time, shows
 *                                     what it compiles to, and runs it (see repl)
 *     xscript //C //Stats app         compiles, and says how big, how fast and how many
 *                                     tokens each file was (see compileFile)
 *
 * `xscript //?` lists the switches. run.js and compile.js call this file too,
 * for the commands they have always taken: `cscript //nologo run.js hello.js`
 * and `cscript //nologo compile.js app`.
 * Keep it next to baseline.js.
 *
 * A file runs as a module, so it can import other files and use `await` at its top level.
 * A file that compiling made runs at JScript's own speed; any other file is interpreted,
 * unless //Cache is given: then it is compiled once, and its copy kept for later runs.
 * An error nothing catches is printed, and the run ends with exit code 1,
 * so a batch file or a scheduled task can tell that it failed.
 * Under //B, as under cscript, errors print nothing and the exit code is 0.
 *
 * For experienced developers:
 * cscript takes every switch that starts with //, wherever it is on the line,
 * and keeps the ones it uses from the script. So xscript.bat sorts them:
 * it keeps its own, hands cscript the rest,
 * and tells this file all of them in the XSCRIPT_OPTIONS environment variable,
 * which this file then removes, so that programs a script starts do not inherit it.
 * run.js and compile.js set XSCRIPT_ENTRY instead, before they evaluate this file.
 * A compiled file is recognized by the hash in its header,
 * and runs natively through `baseline.importModule`;
 * any other file runs through `baseline.eval` with its own path,
 * which its relative imports and `import.meta.url` resolve against.
 * The errors counted are the file's own, and those the runtime reports
 * (`baseline.uncaughtErrors`): errors from promise callbacks and timers,
 * and rejections nothing handled.
 */

var fileSystem = new ActiveXObject("Scripting.FileSystemObject")
    , here       = fileSystem.GetParentFolderName(WScript.ScriptFullName);

// The globals the runtime may install, and their values before it loads, so that
// installedGlobals can tell which ones it set: a component must declare those
// (componentXml).
var COMPONENT_GLOBALS = [
        'AggregateError', 'ArrayBuffer', 'AsyncDisposableStack', 'Atomics', 'BigInt', 'BigInt64Array', 'BigUint64Array', 'DataView',
        'Date', 'DisposableStack', 'Error', 'EvalError', 'FinalizationRegistry', 'Float16Array', 'Float32Array', 'Float64Array',
        'Function', 'Int16Array', 'Int32Array', 'Int8Array', 'Iterator', 'JSON', 'Map', 'Number', 'Promise', 'Proxy', 'RangeError',
        'ReferenceError', 'Reflect', 'RegExp', 'Set', 'SharedArrayBuffer', 'String', 'SuppressedError', 'Symbol', 'SyntaxError',
        'TypeError', 'URIError', 'Uint16Array', 'Uint32Array', 'Uint8Array', 'Uint8ClampedArray', 'WeakMap', 'WeakRef', 'WeakSet',
        'baseline', 'clearInterval', 'clearTimeout', 'globalThis', 'parseFloat', 'parseInt', 'queueMicrotask', 'setInterval', 'setTimeout'
    ]
    , globalsBefore = {};

component_globals: for(var index = 0; index < COMPONENT_GLOBALS.length; ++index)
    globalsBefore['$' + COMPONENT_GLOBALS[index]] = this[COMPONENT_GLOBALS[index]];

// This must stay at the top level of the script, not inside a function:
// only there does eval make baseline a global,
// since JScript runs eval in its caller's scope.
eval(fileSystem.OpenTextFile(here + "\\baseline.js").ReadAll());

// When baseline.js last changed: a compiled copy older than that is out of date.
var runtimeChanged = new Date(fileSystem.GetFile(here + "\\baseline.js").DateLastModified).getTime();

/**
 * The compiled copy of a module that baseline.importModule runs in the module's
 * place: the one `xscript //C` put in the dist folder beside it, while that copy is
 * newer than the module and than baseline.js. An older one is out of date, and the
 * module runs from its source. The times are whole seconds, so a copy made in the
 * same second as a change counts as out of date too. //debugger runs sources only,
 * so it turns this off.
 *
 * @param {string} path - the module's resolved path
 * @returns {?string} the copy's path, or null
 */
function freshCopy(path /*:string*/) /*:?string*/ {
    var copy = fileSystem.GetParentFolderName(path) + "\\dist\\" + fileSystem.GetFileName(path)
        , made;

    if(!fileSystem.FileExists(copy))
        return null;

    made = new Date(fileSystem.GetFile(copy).DateLastModified).getTime();

    return made > runtimeChanged && fileSystem.FileExists(path) && made > new Date(fileSystem.GetFile(path).DateLastModified).getTime() ? copy : null;
}

baseline.compiledCopy = freshCopy;

/**
 * //Cache: the folder that keeps the compiled copies of what ordinary runs
 * import, one copy for each source file: XSCRIPT_CACHE when it is set, or
 * else xscript\cache in the user's local application data.
 *
 * @returns {string}
 */
function cacheFolder() /*:string*/ {
    var shell   = new ActiveXObject("WScript.Shell")
        , given = shell.Environment("Process")("XSCRIPT_CACHE");

    return given ? fileSystem.GetAbsolutePathName(given) : shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") + "\\xscript\\cache";
}

/**
 * Makes a folder, and the ones above it that are missing.
 *
 * @param {string} path
 */
function makeFolder(path /*:string*/) /*:void*/ {
    if(fileSystem.FolderExists(path))
        return;

    makeFolder(fileSystem.GetParentFolderName(path));
    fileSystem.CreateFolder(path);
}

/**
 * Writes a file as UTF-8, replacing what is there.
 *
 * @param {string} path
 * @param {string} text
 */
function writeText(path /*:string*/, text /*:string*/) /*:void*/ {
    var stream = new ActiveXObject("ADODB.Stream");

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(text);
    stream.SaveToFile(path, 2);
    stream.Close();
}

// The runtime's hash, once cacheRuntimeKey has found it for this run.
var runtimeKey = null;

/**
 * The hash of baseline.js's text, which every cached copy's name holds, so that a
 * changed runtime passes its old copies over. It is kept in the cache folder with
 * baseline.js's size and time, and baseline.js is hashed again only when those
 * change; a file for each baseline.js, by its folder, lets two of them share it.
 *
 * @param {string} folder - the cache folder
 * @returns {string}
 */
function cacheRuntimeKey(folder /*:string*/) /*:string*/ {
    if(runtimeKey != null)
        return runtimeKey;

    var hash     = baseline.internals.hashText
        , file   = fileSystem.GetFile(here + "\\baseline.js")
        , stamp  = file.Size + " " + new Date(file.DateLastModified).getTime()
        , record = folder + "\\runtime-" + hash(here.toLowerCase()) + ".txt"
        , kept   = fileSystem.FileExists(record) ? String(baseline.loader(record)).split(" ") : [];

    if(kept.length === 3 && kept[0] + " " + kept[1] === stamp)
        return runtimeKey = kept[2];

    runtimeKey = hash(String(baseline.loader(here + "\\baseline.js")));
    writeText(record, stamp + " " + runtimeKey);

    return runtimeKey;
}

// The copies this run has found or made, by full path in lower case.
var cachedCopies = {};

/**
 * //Cache: the compiled copy of a module in the cache folder, compiled now when
 * it is missing or out of date, or null for a file already compiled, which runs
 * as it is, and for one the compiler refuses (`with`, direct eval, top-level
 * await), which runs from its source. A copy's name holds a hash of the file's
 * path, then one of its text, the output format and the runtime, so a change to
 * any of them makes a new copy, and the one it replaces is removed.
 *
 * @param {string} path - the module's resolved path
 * @returns {?string} the copy's path, or null
 */
function cachedCopy(path /*:string*/) /*:?string*/ {
    var key    = path.toLowerCase()
        , hash = baseline.internals.hashText
        , folder, source, stem, copy, result;

    if(own(cachedCopies, key))
        return cachedCopies[key];

    source = String(baseline.loader(path));

    if(/^\/\* @baseline [0-9a-f]{16} /.test(source))
        return cachedCopies[key] = null;

    folder = cacheFolder();
    makeFolder(folder);
    stem   = fileSystem.GetFileName(path) + "." + hash(key).slice(0, 8) + ".";
    copy   = folder + "\\" + stem + hash(source + "\n" + (xscriptOptions.format || "") + "\n" + cacheRuntimeKey(folder)) + ".js";

    if(!fileSystem.FileExists(copy)) {
        try {
            result = baseline(source, withFormat({ use: ['module'], path: path, output: copy }));
        } catch(error) {
            // baseline's error types make native Errors with their own names.
            if(error != null && error.name === 'UnsupportedError')
                return cachedCopies[key] = null;

            throw error;
        }

        removeCopies(folder, stem);
        writeText(copy, result.output);
    }

    return cachedCopies[key] = copy;
}

/**
 * Removes the cached copies of one file, by the start of their names.
 *
 * @param {string} folder
 * @param {string} stem - the file's name and its path's hash, with a dot after
 */
function removeCopies(folder /*:string*/, stem /*:string*/) /*:void*/ {
    var stale = [];

    copies: for(var each = new Enumerator(fileSystem.GetFolder(folder).Files); !each.atEnd(); each.moveNext())
        if(each.item().Name.slice(0, stem.length).toLowerCase() === stem.toLowerCase())
            stale.push(each.item().Path);

    removing: for(var index = 0; index < stale.length; ++index)
        fileSystem.DeleteFile(stale[index], true);
}

/**
 * //Cache's hook for baseline.importModule: a fresh copy that //C put in the
 * dist folder, as without //Cache, or else the cached one.
 *
 * @param {string} path - the module's resolved path
 * @returns {?string} the copy's path, or null
 */
function freshOrCachedCopy(path /*:string*/) /*:?string*/ {
    return freshCopy(path) || cachedCopy(path);
}

/**
 * The switches this run was given: by run.js or compile.js (`XSCRIPT_ENTRY`),
 * or by xscript.bat (`XSCRIPT_OPTIONS`).
 *
 * @returns {object} `{ compile, component, run, logo, help, highlight, lines, debug, repl, stats, cache }`,
 *     each a boolean; `job`, the job //Job names, and `format`, the output format //O names, or null
 */
function readOptions() /*:object*/ {
    var options = { compile: false, component: false, run: true, logo: false, help: false, job: null, format: null, highlight: false, lines: false, debug: false, repl: false, stats: false, cache: false }
        , environment, given;

    if(typeof XSCRIPT_ENTRY == 'string') {
        options.compile = (XSCRIPT_ENTRY === 'compile');
        options.run     = !options.compile;

        return options;
    }

    environment = new ActiveXObject("WScript.Shell").Environment("Process");
    given       = String(environment("XSCRIPT_OPTIONS")).match(/\S+/g) || [];

    try {
        environment.Remove("XSCRIPT_OPTIONS");
    } catch(notSet) {
        // It was not set: xscript.js was run without xscript.bat.
        /* INTENTIONALLY LEFT BLANK */
    }

    given: for(var index = 0; index < given.length; ++index)
        switch(given[index].toUpperCase()) {
            case '//C': {
                options.compile = true
            } break;
            case '//C:WSC': {
                options.compile = true;
                options.component = true;
            } break;
            case '//R': {
                options.run = true
            } break;
            case '//LOGO': {
                options.logo = true
            } break;
            case '//NOLOGO': {
                options.logo = false
            } break;
            case '//?': {
                options.help = true
            } break;
            case '//HIGHLIGHT': {
                options.highlight = true
            } break;
            case '//HIGHLIGHT:LINES': {
                options.highlight = true;
                options.lines = true;
            } break;
            case '//DEBUGGER': {
                options.debug = true
            } break;
            case '//REPL': {
                options.repl = true
            } break;
            case '//STATS': {
                options.stats = true
            } break;
            case '//CACHE': {
                options.cache = true
            } break;
            default: {
                if(/^\/\/JOB:/i.test(given[index]))
                    options.job = given[index].slice(6);

                if(/^\/\/O:/i.test(given[index]))
                    options.format = given[index].slice(4).toLowerCase();
            } break;
        } // :given | switch given[index].toUpperCase()

    // //C alone compiles; //R comes back with it only when it was given too.
    if(options.compile)
        options.run = /(^|\s)\/\/R(\s|$)/i.test(given.join(' '));

    return options;
}

var xscriptOptions = readOptions()
    , xscriptGlobal  = this
    , interactive  = WScript.Interactive
    , runFailed    = false;

if(xscriptOptions.cache)
    baseline.compiledCopy = freshOrCachedCopy;

// The compiler's warnings (baseline.warn) go to the standard error, as an
// uncaught error does; under //B, which shows neither, they are dropped.
if(!interactive)
    baseline.warn = function() { /* INTENTIONALLY LEFT BLANK */ };

/**
 * Writes a line to the standard output stream,
 * or as a message box under wscript, which has none.
 *
 * @param {string} text
 */
function say(text /*:string*/) /*:void*/ {
    try {
        WScript.StdOut.WriteLine(text);
    } catch(noStream) {
        WScript.Echo(text);
    }
}

/**
 * Prints an error nothing caught, as the runtime prints one from a timer,
 * and marks the run as failed. Under //B it prints nothing, as cscript does.
 *
 * @param {*} error - what was thrown, or a rejected promise's reason
 */
function reportUncaught(error /*:any*/) /*:void*/ {
    var text = (error != null && typeof error.line == 'number' && typeof error.column == 'number')
        ? errorPointer(error)
        : "Uncaught " + (error != null && error.name != null ? error.name + ": " + error.message : String(error));

    runFailed = true;

    if(!interactive)
        return;

    try {
        WScript.StdErr.WriteLine(text);
    } catch(noStream) {
        WScript.Echo(text);
    }
}

/**
 * A syntax error as a picture of the code around it: three lines either side,
 * numbered, and a `^` under the spot, with the message beside it:
 *
 *      10|    increment() {
 *      11|        return this = #count;
 *        |                    ^ Uncaught SyntaxError: Invalid left-hand side in assignment (at tour.js:11:21)
 *      12|    }
 *
 * For experienced developers:
 * the lines come from the file the error names (`path`, which baseline adds where
 * it knows the file), or else from the one line the error carries (`source`).
 * The `^` line copies the tabs before the spot, so it lines up however the tabs show.
 *
 * @param {object} error - an error with `line` and `column`, counted from 1
 * @returns {string}
 */
function errorPointer(error /*:object*/) /*:string*/ {
    var message  = String(error.message).replace(/ \(line \d+, column \d+\)$/, '')
        , line     = error.line
        , column   = error.column
        , path     = error.path != null ? String(error.path) : null
        , lines    = null
        , breaks   = new RegExp('\\r\\n|[\\r\\n' + String.fromCharCode(0x2028, 0x2029) + ']')
        , first, last, width, at, folder, text, out;

    if(path != null)
        try {
            lines = String(baseline.loader(path)).split(breaks);
        } catch(unreadable) {
            lines = null;
        }

    // The file must hold the line the error saw; otherwise show that line alone.
    if(false
        || lines == null
        || lines.length < line
        || (error.source != null && lines[line - 1] !== String(error.source))
    ) {
        lines = [];
        lines[line - 1] = error.source != null ? String(error.source) : '';
        first = last = line;
    } else {
        first = Math.max(1, line - 3);
        last  = Math.min(lines.length, line + 3);
    }

    folder = new ActiveXObject("WScript.Shell").CurrentDirectory + "\\";
    at     = path == null ? '' : path.toLowerCase().indexOf(folder.toLowerCase()) === 0 ? path.slice(folder.length) : path;
    width  = String(last).length + 1;
    out    = [];

    numbers: for(var number = first; number <= last; ++number) {
        text = lines[number - 1] == null ? '' : lines[number - 1];
        out.push(new Array(width - String(number).length + 1).join(' ') + number + '|' + text);

        if(number === line)
            out.push(new Array(width + 1).join(' ') + '|' + text.slice(0, column - 1).replace(/[^\t]/g, ' ') + '^ Uncaught ' + error.name + ': ' + message + ' (at ' + (at ? at + ':' : '') + line + ':' + column + ')');
    }

    return out.join('\n');
}

/**
 * Whether the window shows colors, by the console folder's test (colorsWanted in
 * console/console.esx.js): NO_COLOR set turns them off and FORCE_COLOR set turns them on;
 * otherwise they are on in Windows Terminal (WT_SESSION), ConEmu (ConEmuANSI=ON),
 * a terminal that names itself (TERM), or a console with the registry's
 * VirtualTerminalLevel set. Never under wscript, whose message boxes show no colors.
 *
 * @returns {boolean}
 */
function colorsWanted() /*:boolean*/ {
    var shell = new ActiveXObject("WScript.Shell");

    function variable(name /*:string*/) /*:?string*/ {
        var value = shell.ExpandEnvironmentStrings('%' + name + '%');

        return value === '%' + name + '%' ? null : value;
    }

    try {
        if(WScript.StdOut == null)
            return false;
    } catch(noStream) {
        return false;
    }

    if(variable('NO_COLOR') != null)
        return false;

    if(false
        || variable('FORCE_COLOR') != null
        || variable('WT_SESSION') != null
        || variable('ConEmuANSI') === 'ON'
        || variable('TERM') != null
    )
        return true;

    try {
        return shell.RegRead('HKCU\\Console\\VirtualTerminalLevel') == 1;
    } catch(unset) {
        return false;
    }
}

/**
 * baseline's logograph, `{ [base line] }`: when the window shows colors, each character
 * but the spaces takes the next color of the console's bright rainbow
 * (red, yellow, green, cyan, blue, magenta), as docs/logo.svg blends them.
 *
 * @param {boolean} colored
 * @returns {string}
 */
function logograph(colored /*:boolean*/) /*:string*/ {
    var text    = '{ [base line] }'
        , rainbow = [91, 93, 92, 96, 94, 95]
        , painted = ''
        , next    = 0;

    if(!colored)
        return text;

    characters: for(var index = 0; index < text.length; ++index)
        painted += text.charAt(index) === ' ' ? ' ' : '\x1b[' + rainbow[next++ % rainbow.length] + 'm' + text.charAt(index);

    return painted + '\x1b[0m';
}

/**
 * The version baseline's logo shows: major and minor, the patch when it is not 0,
 * and the assistant baseline was made with.
 *
 * @returns {string} such as `1.0-claude`
 */
function logoVersion() /*:string*/ {
    var parts = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(baseline.version)) || [null, '0'];

    return parts[1] + '.' + (parts[2] || '0') + (parts[3] && parts[3] !== '0' ? '.' + parts[3] : '') + '-claude';
}

/**
 * Prints how to call xscript.
 */
function printUsage() /*:void*/ {
    say([
        "Runs or compiles a modern JavaScript file on Windows Script Host.",
        "",
        "    xscript FILE [arguments]       runs it",
        "    xscript //Cache FILE           runs it compiled, keeping the copy for later runs",
        "    xscript //C FOLDER             compiles every .js file in it, into FOLDER\\dist",
        "    xscript //C FILE               compiles one file, into its folder's dist",
        "    xscript //C //R FILE           compiles one file, then runs the compiled copy",
        "    xscript //highlight FILE       prints it with its syntax in color; every other",
        "                                   switch is ignored",
        "    xscript //highlight:lines FILE prints it so, its lines numbered",
        "    xscript //debugger FILE        runs it under the debugger: it stops before its first",
        "                                   statement, and the inspector opens in its own window",
        "    xscript //repl                 reads code an entry at a time, shows what it compiles",
        "                                   to, and runs it; .help lists its commands",
        "",
        "Switches, anywhere on the line:",
        "    //B           batch mode: errors and prompts print nothing, and the exit code is 0",
        "    //C           compile instead of running",
        "    //C:wsc       compile a module into a Windows Script Component, in dist",
        "    //Cache       run compiled copies, kept in %LOCALAPPDATA%\\xscript\\cache, each",
        "                  compiled again when its file or baseline.js changes",
        "    //D           turn on the script debugger for `debugger` statements",
        "    //H:WScript   run with wscript.exe (or //H:CScript, the default) for this run only",
        "    //I           interactive mode, the default",
        "    //Job:id      run this job of a .wsf file; by default, the first job with",
        "                  accent=\"esx\" scripts, or else the first job",
        "    //Logo        show the logos; //NoLogo, the default, hides them",
        "    //O:format    lay compiled code out as minify, beautify or typify",
        "    //R           run the file, the default; with //C, run the compiled copy",
        "    //S           save //Cache, //Logo, //NoLogo, //H and cscript's switches given with",
        "                  it for later runs (in %APPDATA%\\xscript); //S alone clears them",
        "    //Stats       with //C, say each file's size before and after, its time and its tokens",
        "    //T:nn        stop the run after nn seconds",
        "    //U           use Unicode for redirected input and output",
        "    //X           start the script in the debugger",
        "    //?           show this",
        "",
        "//E is refused: it would choose the engine for xscript itself."
    ].join("\n"));
}

/**
 * Options for baseline() or baseline.eval, with the output format //O names, if any.
 * baseline.eval takes it for the compiled copy //D will run; it has no other effect there.
 *
 * @param {object} options
 * @returns {object} the same options
 */
function withFormat(options /*:object*/) /*:object*/ {
    if(xscriptOptions.format != null)
        options.outputFormat = xscriptOptions.format;

    return options;
}

// What //Stats has counted so far, for a folder's total.
var statsTotal = { files: 0, input: 0, output: 0, ms: 0, tokens: 0 };

// The files this run has compiled, by full path in lower case, each with its copy's
// path, so that a module two files import is compiled once.
var compiledFiles = {};

/**
 * Compiles one file, as a module, into a folder, then each local module it imports
 * into the dist folder beside that module (compileImports).
 * The compiled copy keeps the file's name, and is written as UTF-8; its header
 * names the source, so that the copy resolves its imports from there.
 * Its relative `script:` imports are rebased onto that folder,
 * so they still name the components beside the source.
 * Under //Stats, a line after it says how big the file was before and after,
 * how long compiling took, and how many tokens it had.
 *
 * @param {string} path   - the file to compile
 * @param {string} folder - where the compiled copy goes
 * @returns {string} the compiled copy's path
 */
function compileFile(path /*:string*/, folder /*:string*/) /*:string*/ {
    var key = fileSystem.GetAbsolutePathName(path).toLowerCase();

    if(Object.prototype.hasOwnProperty.call(compiledFiles, key))
        return compiledFiles[key];

    var copy     = folder + "\\" + fileSystem.GetFileName(path)
        , source = baseline.loader(path)
        , result = baseline(source, withFormat({ use: ['module'], path: path, output: copy }))
        , output = result.output
        , tokens;

    compiledFiles[key] = copy;
    writeText(copy, output);

    WScript.Echo("compiled " + path);

    if(xscriptOptions.stats) {
        tokens = countTokens(String(source), result.abstractSyntaxTree);
        WScript.Echo(statsLine(fileSystem.GetFileName(path), String(source).length, String(output).length, result.transformingTook, tokens));
        statsTotal.files  += 1;
        statsTotal.input  += String(source).length;
        statsTotal.output += String(output).length;
        statsTotal.ms     += result.transformingTook;
        statsTotal.tokens += tokens;
    }

    compileImports(path, result.abstractSyntaxTree);

    return copy;
}

/**
 * Compiles the local modules a file imports, each into the dist folder beside it,
 * and theirs in turn: those that its imports, its `export … from`s and its import()
 * of a string name by a relative path. A `script:` import names a component,
 * which //C:wsc makes, and a bare name a file the importer's folder does not
 * decide, so neither is followed. import() of anything other than a string cannot
 * be followed; a note says so, and the module it loads runs from its source, or
 * from a copy compiled before.
 *
 * @param {string} path      - the importing file
 * @param {object} program   - its syntax tree, as baseline() gives it
 */
function compileImports(path /*:string*/, program /*:object*/) /*:void*/ {
    var name = fileSystem.GetFileName(path);

    eachNode(program, function(node /*:object*/) /*:void*/ {
        var dependency, folder;

        if(node.type === 'ImportExpression' && node.source.type !== 'StringLiteral')
            WScript.Echo("note: " + name + " line " + node.line + ": import() of an expression is not followed, so the module it loads is not compiled");

        if(false
            || !/^(ImportDeclaration|ExportAllDeclaration|ExportNamedDeclaration|ImportExpression)$/.test(node.type)
            || node.source == null
            || node.source.type !== 'StringLiteral'
            || (dependency = resolveModule(node.source.value, path)) == null
        )
            return;

        if(!fileSystem.FileExists(dependency)) {
            WScript.Echo("note: " + name + " line " + node.line + " imports " + node.source.value + ", which is not there");

            return;
        }

        folder = fileSystem.GetParentFolderName(dependency) + "\\dist";

        if(!fileSystem.FolderExists(folder))
            fileSystem.CreateFolder(folder);

        compileFile(dependency, folder);
    });
}

/**
 * One line of //Stats: `main.js: 12.4 KB -> 31.0 KB, 85 ms, 2,340 tokens`.
 *
 * @param {string} name
 * @param {number} input  - the source's length
 * @param {number} output - the compiled copy's length
 * @param {number} ms     - how long compiling took
 * @param {number} tokens
 * @returns {string}
 */
function statsLine(name /*:string*/, input /*:number*/, output /*:number*/, ms /*:number*/, tokens /*:number*/) /*:string*/ {
    return name + ": " + size(input) + " -> " + size(output) + ", " + ms + " ms, " + grouped(tokens) + " tokens";
}

/**
 * A length in characters as a size: bytes below a kilobyte (of 1024), then
 * kilobytes, then megabytes, to one decimal.
 *
 * @param {number} length
 * @returns {string}
 */
function size(length /*:number*/) /*:string*/ {
    if(length < 1024)
        return length + " B";

    return length < 1048576 ? (length / 1024).toFixed(1) + " KB" : (length / 1048576).toFixed(1) + " MB";
}

/**
 * A whole number with its thousands grouped: 2,340.
 *
 * @param {number} number
 * @returns {string}
 */
function grouped(number /*:number*/) /*:string*/ {
    var text = String(number);

    while(/\d{4}/.test(text))
        text = text.replace(/(\d)(\d{3})(?!\d)/, '$1,$2');

    return text;
}

/**
 * Calls `visit` on each node of a syntax tree, once: analysis links some nodes to
 * others, so a node is known by its type and place.
 *
 * @param {object} program
 * @param {function} visit - (node) => void
 */
function eachNode(program /*:object*/, visit /*:function*/) /*:void*/ {
    var stack  = [program]
        , seen = {}
        , node, key, value;

    walking: while(stack.length) {
        node = stack.pop();
        visit(node);

        keys: for(key in node) {
            value = node[key];

            if(false
                || key === 'comments'
                || value == null
                || typeof value !== 'object'
            )
                continue keys;

            if(value instanceof Array) {
                items: for(var item = 0; item < value.length; ++item)
                    if(true
                        && value[item] != null
                        && typeof value[item].type === 'string'
                        && !seen['$' + value[item].type + value[item].start + ':' + value[item].end]
                    ) {
                        seen['$' + value[item].type + value[item].start + ':' + value[item].end] = true;
                        stack.push(value[item]);
                    }

                continue keys;
            }

            if(true
                && typeof value.type === 'string'
                && typeof value.start === 'number'
                && !seen['$' + value.type + value.start + ':' + value.end]
            ) {
                seen['$' + value.type + value.start + ':' + value.end] = true;
                stack.push(value);
            }
        } // :keys
    } // :walking
}

/**
 * How many tokens a source has, as baseline's lexer reads them, without its
 * comments and white space. The lexer is told where a regular expression starts
 * and where a template goes on after a substitution, as the parser would tell it,
 * from the tree: a RegExpLiteral's start, and each later part of a template, which
 * starts at the `}` closing the substitution before it.
 *
 * @param {string} source
 * @param {object} program - the source's tree, as baseline() gives it
 * @returns {number}
 */
function countTokens(source /*:string*/, program /*:object*/) /*:number*/ {
    var regexes   = {}
        , resumes = {}
        , count   = 0
        , lexer, state, token;

    eachNode(program, function(node /*:object*/) /*:void*/ {
        if(node.type === 'RegExpLiteral')
            regexes['$' + node.start] = true;

        if(node.type === 'TemplateLiteral')
            quasis: for(var index = 1; index < node.quasis.length; ++index)
                resumes['$' + node.quasis[index].start] = true;
    });

    lexer = new baseline.internals.Lexer(source, { module: program.sourceType === 'module', proposals: true });
    state = { pos: 0, line: 1, lineStart: 0 };

    reading: while(true) {
        token = lexer.next(state, false);

        if(regexes['$' + token.start])
            token = lexer.next(state, true);
        else if(true
            && token.type === 'punct'
            && token.value === '}'
            && resumes['$' + token.start]
        )
            token = lexer.continueTemplate({ pos: token.start + 1, line: token.line, lineStart: token.endLineStart }, token.start);

        if(token.type === 'eof')
            break reading;

        ++count;
        state = { pos: token.end, line: token.endLine, lineStart: token.endLineStart };
    } // :reading

    return count;
}

/**
 * Compiles a file into its folder's dist, or every .js file in a folder into its own dist.
 *
 * @param {string} target - a file or a folder
 * @returns {?string} the compiled copy's path, for a file; null for a folder
 */
function compileTarget(target /*:string*/) /*:?string*/ {
    var isFolder = fileSystem.FolderExists(target)
        , source   = isFolder ? target : fileSystem.GetParentFolderName(target)
        , dist     = source + "\\dist";

    if(!fileSystem.FolderExists(dist))
        fileSystem.CreateFolder(dist);

    if(!isFolder)
        return compileFile(target, dist);

    compiling: for(var files = new Enumerator(fileSystem.GetFolder(source).Files); !files.atEnd(); files.moveNext())
        if(/\.js$/i.test(files.item().Name))
            compileFile(files.item().Path, dist);

    if(xscriptOptions.stats && statsTotal.files > 1)
        WScript.Echo(statsLine(statsTotal.files + " files", statsTotal.input, statsTotal.output, statsTotal.ms, statsTotal.tokens));

    return null;
}

/**
 * Compiles a module into a Windows Script Component, dist\NAME.wsc beside it,
 * which `GetObject("script:...")` loads, or `import X from "script:..."`.
 * Each `export * as Name from "./file.js"` in the module becomes a component
 * with that id, offering the exports of that file; the module's other exports
 * become a component named after the module's file. In each:
 * - an exported function is a method, which waits for a promise it returns,
 *   so that the caller gets the value it settles to;
 * - an exported class is a method that makes a new instance;
 * - any other value is a property to read.
 *
 * For experienced developers:
 * a .wsc file stops loading at about 512 KB, and baseline.js is three times that,
 * so a component loads it from disk: the file `%BASELINE_JS%` names, or else
 * the baseline.js that compiled it, by its full path, since a component cannot
 * tell where it is. The modules it needs are compiled into it, and served to
 * baseline.importModule by a replaced baseline.loader. Each instance loads the
 * runtime, about 0.3 s. A `default` export is refused, since `component.default`
 * is a syntax error in JScript, and so is a name that is not an identifier.
 *
 * @param {string} entry - the module to compile
 * @returns {string} the component file's path
 */
function compileComponent(entry /*:string*/) /*:string*/ {
    var folder     = fileSystem.GetParentFolderName(entry)
        , name       = fileSystem.GetBaseName(entry)
        , dist       = folder + "\\dist"
        , wsc        = dist + "\\" + name + ".wsc"
        , program    = parseModule(entry)
        , exported   = moduleExports(entry, {})
        , components = []
        , direct     = {}
        , hasDirect  = false
        , modules    = {}
        , parts, text, statement, members;

    characters: for(var index = 0; index < program.body.length; ++index) {
        statement = program.body[index];

        if(statement.type === 'ExportAllDeclaration' && statement.exported != null) {
            members = moduleExports(resolveModule(statement.source.value, entry), {});
            components.push({ id: exportName(statement.exported), file: resolveModule(statement.source.value, entry), members: members });
            delete exported['$' + exportName(statement.exported)];
        }
    }

    exported_keys: for(var key in exported)
        if(Object.prototype.hasOwnProperty.call(exported, key)) {
            direct[key] = exported[key];
            hasDirect   = true;
        }

    if(hasDirect)
        components.push({ id: name, file: entry, members: direct });

    if(!components.length)
        throw new Error("//C:wsc found nothing to offer in " + entry + ": export functions, classes or values, or export * as Name from \"./file.js\"");

    parts = [
        '<?xml version="1.0"?>',
        '<!-- Compiled by xscript //C:wsc from ' + entry.replace(/--/g, '- -') + '. Compile it again after changing it or updating baseline.js. -->',
        '<package>'
    ];

    components: for(index = 0; index < components.length; ++index) {
        collectModules(components[index].file, modules);
        parts.push(componentXml(components[index], name, modules));
    }

    parts.push('</package>', '');
    text = parts.join('\r\n');

    if(text.length > 500 * 1024)
        throw new Error(wsc + " would be " + Math.ceil(text.length / 1024) + " KB, and a .wsc file stops loading at about 512 KB: offer fewer files in one component");

    if(!fileSystem.FolderExists(dist))
        fileSystem.CreateFolder(dist);

    var file = fileSystem.CreateTextFile(wsc, true, false);

    file.Write(text);
    file.Close();

    WScript.Echo("compiled " + entry + " into " + wsc);

    return wsc;
}

/**
 * A module file's syntax tree, from baseline's parser.
 *
 * @param {string} path
 * @returns {object}
 */
function parseModule(path /*:string*/) /*:object*/ {
    return baseline.internals.parse(String(baseline.loader(path)), { module: true });
}

/**
 * A relative module specifier, as a full path from the importing file;
 * null for one that is not relative, such as a `script:` one.
 *
 * @param {string} specifier
 * @param {string} from - the importing file
 * @returns {?string}
 */
function resolveModule(specifier /*:string*/, from /*:string*/) /*:?string*/ {
    if(!/^\.\.?[\\\/]/.test(specifier))
        return null;

    return fileSystem.GetAbsolutePathName(fileSystem.BuildPath(fileSystem.GetParentFolderName(from), specifier));
}

/**
 * An export or import name: an identifier's name, or a string's value.
 *
 * @param {object} node
 * @returns {string}
 */
function exportName(node /*:object*/) /*:string*/ {
    return node.type === 'Identifier' ? node.name : String(node.value);
}

/**
 * What a module exports, read from its syntax tree without running it:
 * each name, keyed with `$`, as 'function', 'class' or 'value'. Re-exports and
 * exported imports are followed into the files they name.
 *
 * @param {?string} path   - the module, or null for one that cannot be read (a value)
 * @param {object} visited - the modules on the way here, so that a cycle stops
 * @returns {object}
 */
function moduleExports(path /*:?string*/, visited /*:object*/) /*:object*/ {
    var exported = {}
        , locals   = {}
        , imports  = {}
        , program, statement, declaration, specifier, from, key;

    if(path == null || Object.prototype.hasOwnProperty.call(visited, path.toLowerCase()))
        return exported;

    visited[path.toLowerCase()] = true;
    program = parseModule(path);

    /**
     * What a declaration exports, as an importer sees it: a function, a class, or
     * any other value.
     *
     * @param {?object} node
     * @returns {string}
     */
    function kindOf(node /*:?object*/) /*:string*/ {
        if(node == null)
            return 'value';

        switch(node.type) {
            case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
                return 'function'
            }
            case 'ClassDeclaration': case 'ClassExpression': {
                return 'class'
            }
        } // :switch node.type

        return 'value';
    }

    // An imported name's kind, from the module it comes from.
    function importedKind(local /*:string*/) /*:string*/ {
        var link = imports['$' + local]
            , kinds;

        if(link.imported === '*')
            return 'value';

        kinds = moduleExports(resolveModule(link.source, path), visited);

        return kinds['$' + link.imported] || 'value';
    }

    function localKind(local /*:string*/) /*:string*/ {
        if(Object.prototype.hasOwnProperty.call(locals, '$' + local))
            return locals['$' + local];

        if(Object.prototype.hasOwnProperty.call(imports, '$' + local))
            return importedKind(local);

        return 'value';
    }

    characters: for(var index = 0; index < program.body.length; ++index) {
        statement   = program.body[index];
        declaration = statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration' ? statement.declaration : statement;

        if(declaration == null)
            continue characters;

        if((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id != null)
            locals['$' + declaration.id.name] = kindOf(declaration);

        if(declaration.type === 'VariableDeclaration')
            declarations: for(var each = 0; each < declaration.declarations.length; ++each)
                if(declaration.declarations[each].id.type === 'Identifier')
                    locals['$' + declaration.declarations[each].id.name] = kindOf(declaration.declarations[each].init);

        if(statement.type === 'ImportDeclaration')
            specifiers: for(each = 0; each < statement.specifiers.length; ++each) {
                specifier = statement.specifiers[each];
                imports['$' + specifier.local.name] = {
                    source: statement.source.value,
                    imported: specifier.type === 'ImportDefaultSpecifier' ? 'default' : specifier.type === 'ImportNamespaceSpecifier' ? '*' : exportName(specifier.imported)
                };
            }
    }

    characters: for(index = 0; index < program.body.length; ++index) {
        statement = program.body[index];

        switch(statement.type) {
            case 'ExportDefaultDeclaration': {
                exported.$default = kindOf(statement.declaration)
            } break;

            case 'ExportAllDeclaration': {
                if(statement.exported != null) {
                    exported['$' + exportName(statement.exported)] = 'value'
                } else {
                    from = moduleExports(resolveModule(statement.source.value, path), visited);

                    from_keys: for(key in from)
                        if(true
                            && Object.prototype.hasOwnProperty.call(from, key)
                            && key !== '$default'
                            && !Object.prototype.hasOwnProperty.call(exported, key)
                        )
                            exported[key] = from[key];
                }
            } break;

            case 'ExportNamedDeclaration': {
                if(statement.declaration != null) {
                    declaration = statement.declaration;

                    if(declaration.type === 'VariableDeclaration') {
                        declarations: for(each = 0; each < declaration.declarations.length; ++each)
                            if(declaration.declarations[each].id.type === 'Identifier')
                                exported['$' + declaration.declarations[each].id.name] = locals['$' + declaration.declarations[each].id.name];
                            else
                                throw new Error("//C:wsc cannot tell the names a destructuring export makes, in " + path);
                    } else {
                        exported['$' + declaration.id.name] = kindOf(declaration)
                    }
                } else {
                    from = statement.source != null ? moduleExports(resolveModule(statement.source.value, path), visited) : null;

                    specifiers: for(each = 0; each < statement.specifiers.length; ++each) {
                        specifier = statement.specifiers[each];
                        exported['$' + exportName(specifier.exported)] = from != null ? from['$' + exportName(specifier.local)] || 'value' : localKind(exportName(specifier.local));
                    }
                }
            } break;
        } // :characters | switch statement.type
    } // :characters

    return exported;
}

/**
 * Compiles a module and the files it imports, which a component then carries:
 * each one's ES3 text, keyed by its full path in lower case.
 *
 * @param {string} path
 * @param {object} modules - the modules so far, which this adds to
 */
function collectModules(path /*:string*/, modules /*:object*/) /*:void*/ {
    var key = path.toLowerCase()
        , program, statement, dependency;

    if(Object.prototype.hasOwnProperty.call(modules, key))
        return;

    modules[key] = String(baseline(baseline.loader(path), withFormat({ use: ['module'], path: path })));
    program      = parseModule(path);

    characters: for(var index = 0; index < program.body.length; ++index) {
        statement = program.body[index];

        if(statement.source != null && (dependency = resolveModule(statement.source.value, path)) != null)
            collectModules(dependency, modules);
    }
}

/**
 * One component's XML: its registration, its public methods and properties, and
 * the script that loads the runtime and the compiled modules, then answers for them.
 *
 * @param {object} component - `{ id, file, members }`
 * @param {string} name      - the compiled module's name, for the progid
 * @param {object} modules   - every compiled module, keyed by path in lower case
 * @returns {string}
 */
function componentXml(component /*:object*/, name /*:string*/, modules /*:object*/) /*:string*/ {
    // The letters spelled out, not \w or the i flag: JScript's \w counts U+0130, the
    // Turkish capital dotted I, as a word character, with or without i, and under i
    // its [A-Z] matches it too, where the spec's are ASCII alone.
    var identifier = /^[A-Za-z_][A-Za-z0-9_]*$/
        , xml        = []
        , script     = []
        , member, kind, inner;

    if(!identifier.test(component.id))
        throw new Error("//C:wsc needs a component name that is an identifier, not \"" + component.id + "\"");

    xml.push('<component id="' + component.id + '">');
    // [^A-Za-z0-9_], not \W, which in JScript would leave U+0130 in the progid.
    xml.push('<registration progid="' + name.replace(/[^A-Za-z0-9_]/g, '_') + '.' + component.id + '" classid="' + stableGuid(component.file.toLowerCase() + '#' + component.id) + '" version="1.00"/>');
    xml.push('<public>');

    // A component's host crashes the process when code calls a global function
    // directly (`setTimeout(...)`) that was added after the script was parsed, as
    // the runtime adds its globals; declared here, they are known from the start.
    script.push(
        'var ' + installedGlobals().join(', ') + ';',
        'var bl$files = new ActiveXObject("Scripting.FileSystemObject")',
        '    , bl$runtime = new ActiveXObject("WScript.Shell").ExpandEnvironmentStrings("%BASELINE_JS%");',
        'if(bl$runtime === "%BASELINE_JS%")',
        '    bl$runtime = ' + jsLiteral(here + "\\baseline.js") + ';',
        'eval(bl$files.OpenTextFile(bl$runtime).ReadAll());',
        'var bl$modules = {};'
    );

    modules_keys: for(var key in modules)
        if(Object.prototype.hasOwnProperty.call(modules, key))
            script.push('bl$modules[' + jsLiteral(key) + '] = ' + jsLiteral(modules[key]) + ';');

    script.push(
        'var bl$read = baseline.loader;',
        'baseline.loader = function(path) {',
        '    var key = bl$files.GetAbsolutePathName(path).toLowerCase();',
        '    return bl$modules.hasOwnProperty(key) ? bl$modules[key] : bl$read(path);',
        '};',
        'var bl$exports = baseline.importModule(' + jsLiteral(component.file) + ');',
        'function bl$arguments(args) { for(var list = [], index = 0; index < args.length; ++index) list.push(args[index]); return list; }'
    );

    members_keys: for(key in component.members) {
        if(!Object.prototype.hasOwnProperty.call(component.members, key))
            continue members_keys;

        member = key.slice(1);
        kind   = component.members[key];
        inner  = 'bl$' + member;

        if(member === 'default')
            throw new Error("//C:wsc cannot offer a default export (" + component.file + "): component.default is a syntax error in JScript, so give it a name");

        if(!identifier.test(member))
            throw new Error("//C:wsc needs export names that are identifiers, not \"" + member + "\" (" + component.file + ")");

        if(kind === 'value') {
            xml.push('  <property name="' + member + '" get="' + inner + '"/>');
            script.push('function ' + inner + '() { return baseline.get(bl$exports, ' + jsLiteral(member) + '); }');
        } else if(kind === 'class') {
            xml.push('  <method name="' + member + '" internalName="' + inner + '"/>');
            script.push('function ' + inner + '() { return Reflect.construct(baseline.get(bl$exports, ' + jsLiteral(member) + '), bl$arguments(arguments)); }');
        } else {
            xml.push('  <method name="' + member + '" internalName="' + inner + '"/>');
            script.push('function ' + inner + '() { return baseline.wait(baseline.get(bl$exports, ' + jsLiteral(member) + ').apply(null, bl$arguments(arguments))); }');
        }
    }

    xml.push('</public>');
    xml.push('<script language="JScript"><![CDATA[');
    xml.push(script.join('\r\n').split(']]>').join(']]]]><![CDATA[>'));
    xml.push(']]></script>');
    xml.push('</component>');

    return xml.join('\r\n');
}

/**
 * The globals the runtime set when it loaded: those of COMPONENT_GLOBALS whose
 * value changed.
 *
 * @returns {Array}
 */
function installedGlobals() /*:Array*/ {
    var names = [];

    component_globals: for(var index = 0; index < COMPONENT_GLOBALS.length; ++index)
        if(xscriptGlobal[COMPONENT_GLOBALS[index]] !== globalsBefore['$' + COMPONENT_GLOBALS[index]])
            names.push(COMPONENT_GLOBALS[index]);

    return names;
}

/**
 * A JScript string literal for a text, in ASCII: anything else, and quotes,
 * backslashes and control characters, become escapes.
 *
 * @param {string} text
 * @returns {string}
 */
function jsLiteral(text /*:string*/) /*:string*/ {
    return '"' + String(text).replace(/[\\"]|[^ -~]/g, function(character, $$, $_) {
        if(character === '\\' || character === '"')
            return '\\' + character;

        return '\\u' + ('000' + character.charCodeAt(0).toString(16)).slice(-4);
    }) + '"';
}

/**
 * A GUID made from a text, the same each time, for a component's classid:
 * four 32-bit hashes of the text with different multipliers.
 *
 * @param {string} text
 * @returns {string} `{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}`
 */
function stableGuid(text /*:string*/) /*:string*/ {
    var multipliers = [31, 37, 131, 257]
        , hex         = '';

    multipliers: for(var word = 0; word < multipliers.length; ++word) {
        var hash = word + 1;

        characters: for(var index = 0; index < text.length; ++index)
            hash = (hash * multipliers[word] + text.charCodeAt(index)) % 4294967296;

        hex += ('0000000' + hash.toString(16)).slice(-8);
    }

    hex = hex.toUpperCase();

    return '{' + hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20, 32) + '}';
}

/**
 * Windows Script Host has no console, no fetch, no crypto, atob or btoa, no
 * TextEncoder or TextDecoder, no DOMParser or XMLSerializer, and no JSONL.
 * Code that uses one without importing it gets the one in its folder beside this file:
 * the copy compiling made, which starts faster, while it is up to date, or else the
 * source, interpreted.
 * The test is for the bare word, since compiled code reads `console` into a temporary
 * before it reads `log` from it.
 *
 * @param {string} source - the code about to run
 */
function loadHelpersFor(source /*:string*/) /*:void*/ {
    loadFolderFor(source, 'console', /\bconsole\b/);
    loadFolderFor(source, 'fetch', /\b(fetch|Headers|Request|Response|ReadableStream)\b/);
    loadFolderFor(source, 'crypto', /\b(crypto|Crypto|SubtleCrypto|CryptoKey|atob|btoa|DOMException|QuotaExceededError)\b/);
    loadFolderFor(source, 'encoding', /\b(TextEncoder|TextDecoder)\b/);
    loadFolderFor(source, 'domparser', /\b(DOMParser|XMLSerializer)\b/);
    loadFolderFor(source, 'jsonl', /\bJSONL\b/);
}

/**
 * Runs a file under the debugger (`//debugger`). The file runs here, interpreted, as
 * runFile runs it, and stops before its first statement; the inspector opens in a
 * window of its own (debugger\inspector.js, with debugger\keys.ps1 reading its keys),
 * and the two talk through a folder under %TEMP% (debugger\program.esx.js). The
 * console, fetch, crypto, encoding, domparser and jsonl load first, so their own code
 * never stops.
 *
 * @param {string} path - the file to run
 */
function debugTarget(path /*:string*/) /*:void*/ {
    var name    = fileSystem.GetFileName(path)
        , shell = new ActiveXObject("WScript.Shell")
        , folder, source, session, stamp;

    if(/\.wsf$/i.test(path))
        throw new Error("//debugger runs a .js file; " + name + " is a Windows Script File");

    if(!fileSystem.FileExists(here + "\\debugger\\program.esx.js"))
        throw new Error("//debugger needs the debugger folder beside xscript.js");

    source = baseline.loader(path);

    if(/^\/\* @baseline [0-9a-f]{16} /.test(source))
        throw new Error("//debugger runs source code; " + name + " was compiled, so debug the file it was compiled from");

    loadHelpersFor(source);

    // The program's own modules run from their sources, so that they can stop.
    baseline.compiledCopy = null;

    folder = shell.ExpandEnvironmentStrings("%TEMP%") + "\\baseline-debugger";
    stamp  = new Date();
    session = folder + "\\" + stamp.getFullYear() + ("0" + (stamp.getMonth() + 1)).slice(-2) + ("0" + stamp.getDate()).slice(-2) + "-" + stamp.getTime() % 100000000 + "-" + Math.floor(Math.random() * 10000);

    if(!fileSystem.FolderExists(folder))
        fileSystem.CreateFolder(folder);

    // A session whose inspector window was closed by its X leaves its folder;
    // those older than two days go.
    old_sessions: for(var old = new Enumerator(fileSystem.GetFolder(folder).SubFolders); !old.atEnd(); old.moveNext()) {
        try {
            if(new Date().getTime() - new Date(old.item().DateLastModified).getTime() > 2 * 24 * 3600 * 1000)
                old.item().Delete(true);
        } catch(busy) {
            /* INTENTIONALLY LEFT BLANK */
        }
    }

    fileSystem.CreateFolder(session);

    shell.Run('cmd /c start "baseline inspector - ' + name.replace(/["%^&|<>]/g, '') + '" cmd /c "powershell -NoProfile -ExecutionPolicy Bypass -File "' + here + '\\debugger\\keys.ps1" | cscript //nologo "' + here + '\\debugger\\inspector.js" "' + session + '""', 0, false);

    try {
        baseline.get(baseline.importModule(here + "\\debugger\\program.esx.js"), "debugFile")(path, session);
    } finally {
        // The inspector clears the folder when it closes; one that never came, or
        // was closed with its window, leaves it here.
        try {
            if(fileSystem.FolderExists(session) && !fileSystem.FileExists(session + "\\inspector.alive"))
                fileSystem.DeleteFolder(session, true);
        } catch(inUse) {
            /* INTENTIONALLY LEFT BLANK */
        }
    }
}

/**
 * Loads NAME\NAME.esx.js, beside this file, when the code uses one of its names and
 * does not import it itself.
 *
 * @param {string} source - the code about to run
 * @param {string} name   - the folder, and its module's name
 * @param {RegExp} uses   - finds a name the module installs
 */
function loadFolderFor(source /*:string*/, name /*:string*/, uses /*:RegExp*/) /*:void*/ {
    var folder = here + "\\" + name;

    if(false
        || !uses.test(source)
        || source.indexOf(name + ".esx.js") >= 0
        || !fileSystem.FileExists(folder + "\\" + name + ".esx.js")
    )
        return;

    // An up-to-date copy runs compiled, its imports too; otherwise the source runs
    // interpreted, and its imports run from their own fresh copies where they have one.
    if(baseline.compiledCopy != null && baseline.compiledCopy(folder + "\\" + name + ".esx.js") != null)
        baseline.importModule(folder + "\\" + name + ".esx.js");
    else
        baseline.eval("import './" + name + ".esx.js';", { use: ['module'], path: folder + "\\run.js" });
}

/**
 * Reads a Windows Script File the way Windows Script Host does: its jobs, and in each
 * job its scripts, objects, resources and references. A file that starts with an XML
 * declaration is strict XML, so a script that is not in a CDATA section has its
 * entities (`&lt;`, `&amp;`, ...) decoded; in a file without one, a script's text is
 * taken as it is, `<` and `&` included, as WSH takes it.
 *
 * @param {string} text - the file's text
 * @returns {array} its jobs, `{ id, scripts, objects, resources, references }`; each script
 *     is `{ attributes, text, line }`, its text's first line in the file
 */
function readWsf(text /*:string*/) /*:array*/ {
    var strict = /^\s*<\?xml\b/i.test(text)
        , tags   = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z][\w.:-]*)([^>]*?)(\/?)>/g
        , jobs   = []
        , job    = null
        , tag, name, attributes, end, content;

    /**
     * An element's text up to its closing tag, without the tag, with a CDATA section
     * unwrapped and, in a strict file, entities decoded outside one.
     */
    function contentOf(element /*:string*/) /*:object*/ {
        var close = new RegExp("</" + element + "\\s*>", "ig")
            , start = tags.lastIndex
            , found, raw, cdata;

        close.lastIndex = start;
        found = close.exec(text);

        if(found == null)
            throw new SyntaxError("This .wsf file's <" + element + "> on line " + lineAt(start) + " is never closed");

        raw           = text.slice(start, found.index);
        tags.lastIndex = close.lastIndex;
        cdata         = /^(\s*)<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw);

        if(cdata)
            return { text: cdata[2], line: lineAt(start + cdata[1].length) };

        return { text: strict ? decodeEntities(raw) : raw, line: lineAt(start) };
    }

    function lineAt(index /*:number*/) /*:number*/ {
        return text.slice(0, index).split("\n").length;
    }

    looping: while((tag = tags.exec(text)) != null) {
        if(tag[2] == null)
            continue looping;

        name       = tag[2].toLowerCase();
        attributes = readAttributes(tag[3]);
        end        = tag[1] === '/';

        if(name === 'job') {
            if(end) {
                job = null
            } else {
                job = { id: attributes.id == null ? null : attributes.id, scripts: [], objects: [], resources: {}, references: [] };
                jobs.push(job);
            }
        } else if(job != null && !end) {
            switch(name) {
                case 'script': {
                    content = tag[4] === '/' ? { text: '', line: lineAt(tag.index) } : contentOf('script');
                    job.scripts.push({ attributes: attributes, text: content.text, line: content.line });
                } break;

                case 'resource': {
                    job.resources['$' + attributes.id] = tag[4] === '/' ? '' : contentOf('resource').text
                } break;

                case 'object': {
                    job.objects.push(attributes)
                } break;

                case 'reference': {
                    job.references.push(attributes)
                } break;
            } // :looping | switch name
        }
    } // :looping

    return jobs;
}

/**
 * An element's attributes, by their names in lower case.
 *
 * @param {string} text - what follows the element's name in its opening tag
 * @returns {object}
 */
function readAttributes(text /*:string*/) /*:object*/ {
    var pattern    = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
        , attributes = {}
        , found;

    // JScript gives a group that took no part an empty string, not undefined,
    // and only one of the three takes part.
    while((found = pattern.exec(text)) != null)
        attributes[found[1].toLowerCase()] = decodeEntities((found[2] || '') + (found[3] || '') + (found[4] || ''));

    return attributes;
}

/**
 * XML's five entities and character references, decoded.
 *
 * @param {string} text
 * @returns {string}
 */
function decodeEntities(text /*:string*/) /*:string*/ {
    return text.replace(/&(lt|gt|amp|quot|apos|#x[0-9a-f]+|#\d+);/gi, function(entity, name, $$, $_) {
        switch(name.toLowerCase()) {
            case 'lt': {
                return '<'
            }
            case 'gt': {
                return '>'
            }
            case 'amp': {
                return '&'
            }
            case 'quot': {
                return '"'
            }
            case 'apos': {
                return "'"
            }
        } // :switch name.toLowerCase()

        return String.fromCharCode(name.charAt(1).toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
    });
}

/**
 * The job of a .wsf file to run: the one //Job names; otherwise the first job
 * with scripts marked `accent="esx"`, so that a file can keep a job for plain
 * cscript first, or else the first job, as cscript takes it.
 *
 * @param {array} jobs
 * @param {?string} id - the job //Job names
 * @returns {object}
 */
function chooseJob(jobs /*:array*/, id /*:?string*/) /*:object*/ {
    if(!jobs.length)
        throw new SyntaxError("This .wsf file has no <job>");

    jobs: for(var index = 0; index < jobs.length; ++index)
        if(id != null ? String(jobs[index].id).toLowerCase() === id.toLowerCase() : markedScripts(jobs[index]).length > 0)
            return jobs[index];

    if(id != null)
        throw new Error("This .wsf file has no job \"" + id + "\"");

    return jobs[0];
}

/**
 * A job's scripts marked `accent="esx"`.
 *
 * @param {object} job
 * @returns {array}
 */
function markedScripts(job /*:object*/) /*:array*/ {
    var marked = [];

    scripts: for(var index = 0; index < job.scripts.length; ++index)
        if(/^esx$/i.test(job.scripts[index].attributes.accent || ''))
            marked.push(job.scripts[index]);

    return marked;
}

/**
 * Runs a job of a Windows Script File. Its scripts share one global scope and run
 * in order, as WSH runs them, then the timers and promise callbacks they left waiting.
 * Only the scripts marked `accent="esx"` run when the job has any; otherwise all its
 * JScript scripts do, as modern JavaScript. Each `<object>` becomes a global, and
 * `getResource(id)` returns a `<resource>`'s text.
 *
 * For experienced developers:
 * a script to run in another language (VBScript, JScript.Encode),
 * an `<object>` with `events="true"`, or a `<reference>`, is refused:
 * none of them can work through baseline's interpreter.
 * Unmarked scripts are skipped when marked ones run, whatever their language.
 * Each script runs as a Script, not a module, through `baseline.eval`;
 * a script written inside the file is padded with blank lines,
 * so that an error's line number is its line in the file.
 *
 * @param {string} path - the .wsf file
 */
function runWsf(path /*:string*/) /*:void*/ {
    var job     = chooseJob(readWsf(baseline.loader(path)), xscriptOptions.job)
        , marked  = markedScripts(job)
        , scripts = marked.length ? marked : job.scripts
        , folder  = fileSystem.GetParentFolderName(path)
        , sources = []
        , script, language, object, source, file;

    if(job.references.length)
        throw new Error("<reference> is not supported: write the constants it would define as values");

    scripts: for(var index = 0; index < scripts.length; ++index) {
        script   = scripts[index];
        language = script.attributes.language || '';

        if(!/^(jscript|javascript)$/i.test(language))
            throw new Error("xscript runs JavaScript; this job's script on line " + script.line + " is " + (language || "in no language"));

        if(script.attributes.src != null) {
            file = fileSystem.GetAbsolutePathName(fileSystem.BuildPath(folder, script.attributes.src));
            sources.push({ text: baseline.loader(file), path: file });
        } else {
            sources.push({ text: new Array(script.line).join("\n") + script.text, path: path })
        }
    }

    objects: for(index = 0; index < job.objects.length; ++index) {
        object = job.objects[index];

        if(/^true$/i.test(object.events || ''))
            throw new Error("<object id=\"" + object.id + "\"> asks for events, which are not supported");

        xscriptGlobal[object.id] = object.progid != null
            ? new ActiveXObject(object.progid)
            : GetObject("new:{" + String(object.classid).replace(/^clsid:/i, '').replace(/^\{|\}$/g, '') + "}");
    }

    xscriptGlobal.getResource = function(id /*:string*/) /*:string*/ {
        if(!own(job.resources, '$' + id))
            throw new Error("This job has no resource \"" + id + "\"");

        return job.resources['$' + id];
    };

    sources: for(index = 0; index < sources.length; ++index)
        loadHelpersFor(sources[index].text);

    sources: for(index = 0; index < sources.length; ++index)
        baseline.eval(sources[index].text, withFormat({ path: sources[index].path }));

    baseline.drain();
}

/**
 * Whether a resource holds a key: Object.prototype.hasOwnProperty, called directly.
 *
 * @param {object} object
 * @param {string} key
 * @returns {boolean}
 */
function own(object /*:object*/, key /*:string*/) /*:boolean*/ {
    return Object.prototype.hasOwnProperty.call(object, key);
}

/**
 * Runs a file as a module, then the timers and promise callbacks it left waiting.
 *
 * @param {string} path - the file to run
 */
function runFile(path /*:string*/) /*:void*/ {
    var source = baseline.loader(path);

    if(/\.wsf$/i.test(path))
        return runWsf(path);

    loadHelpersFor(source);

    // A compiled file starts with baseline's header;
    // importModule checks its hash and runs it natively, as it runs the copy
    // //Cache keeps of any other file.
    if(/^\/\* @baseline [0-9a-f]{16} /.test(source) || (xscriptOptions.cache && baseline.compiledCopy(path) != null))
        baseline.importModule(path);
    else
        baseline.eval(source, withFormat({ use: ['module'], path: path }));

    baseline.drain();
}

/**
 * Prints a file with its syntax in color, by the highlighter in the highlight folder
 * beside this file: the copy compiling made, which starts faster, while it is newer
 * than the source, or else the source, so that a color changed there shows at once.
 * Colors show where the window shows them (colorsWanted).
 * Without the folder, the file prints as it is, without line numbers.
 *
 * @param {string} path      - the file to print
 * @param {boolean} numbered - number its lines (//highlight:lines)
 */
function highlightFile(path /*:string*/, numbered /*:boolean*/) /*:void*/ {
    var source    = baseline.loader(path)
        , module    = here + "\\highlight\\highlight.esx.js"
        , copy      = here + "\\highlight\\dist\\highlight.esx.js"
        , lines;

    // A COM date subtracts to milliseconds; compared directly, two give -1 or 0.
    if(true
        && fileSystem.FileExists(module)
        && fileSystem.FileExists(copy)
        && fileSystem.GetFile(copy).DateLastModified - fileSystem.GetFile(module).DateLastModified >= 0
    )
        module = copy;

    if(!fileSystem.FileExists(module)) {
        say(source.replace(/(\r\n|[\r\n])$/, ''));

        return;
    }

    lines = baseline.get(baseline.importModule(module), 'highlight')(source, { colors: colorsWanted(), lineNumbers: numbered });

    lines: for(var index = 0; index < lines.length; ++index)
        say(lines[index]);
}

/**
 * Reads code from the console an entry at a time (`//repl`), and for each one shows
 * the ES3 it compiles to, runs it, and prints its value, as the console's inspect
 * describes it. What an entry declares stays for the ones after it. An entry goes
 * on over several lines while it is unfinished: an open bracket, template or
 * comment. `.help` lists the commands; `.exit`, or Ctrl+Z then Enter, ends it.
 *
 * For experienced developers:
 * each entry is compiled with "ban headers", so it has no header or footer, and its
 * last statement's value is the completion value runtime.globalEval returns, and
 * with "use globals", so its declarations go on the global object, where the next
 * entry finds them (globalEval's own function would keep them otherwise). The
 * runtime's aliases at the top of each compiled entry (`var bl$ = baseline, ...`)
 * are left out of what is shown. Timers and promise callbacks run after each entry
 * (baseline.drain). An entry that ends with a declaration prints undefined, as
 * Node's REPL does; a `let` or `const` may be declared again by a later entry.
 */
function repl() /*:void*/ {
    var colors    = colorsWanted()
        , dim     = colors ? "\x1b[90m" : ""
        , plain   = colors ? "\x1b[0m" : ""
        , showES3 = true
        , inspect = null
        , entry   = ''
        , line, compiled, code, value, body;

    say("baseline " + logoVersion() + ": type modern JavaScript, see the ES3 it compiles to, then its value.");
    say(".help lists the commands.");

    // The console's inspect describes each value; it is ESX, read once here.
    if(fileSystem.FileExists(here + "\\console\\inspect.esx.js"))
        inspect = baseline.get(baseline.importModule(here + "\\console\\" + (fileSystem.FileExists(here + "\\console\\dist\\inspect.esx.js") ? "dist\\" : "") + "inspect.esx.js"), 'inspect');

    entries: while(true) {
        WScript.StdOut.Write(entry === '' ? "> " : "... ");

        if(WScript.StdIn.AtEndOfStream) {
            say('');

            break entries;
        }

        line = WScript.StdIn.ReadLine();

        if(/^\s*\.break\s*$/.test(line)) {
            entry = '';

            continue entries;
        }

        if(entry === '' && /^\s*\.\w+/.test(line)) {
            switch(line.replace(/^\s+|\s+$/g, '')) {
                case '.exit': {
                    return
                }
                case '.es3': {
                    showES3 = !showES3;
                    say(showES3 ? "Each entry's ES3 shows." : "Each entry's ES3 is hidden.");
                } break;
                case '.help': {
                    say([
                        ".es3     show or hide the ES3 each entry compiles to",
                        ".break   drop an unfinished entry, to start again",
                        ".exit    end; so do Ctrl+Z and Enter",
                        ".help    this"
                    ].join("\n"))
                } break;
                default: {
                    say("No command " + line.replace(/^\s+|\s+$/g, '') + "; .help lists them.")
                } break;
            } // :entries | switch line.replace(/^\s+|\s+$/g, '')

            continue entries;
        }

        entry = entry === '' ? line : entry + "\n" + line;

        if(/^\s*$/.test(entry)) {
            entry = '';

            continue entries;
        }

        try {
            compiled = baseline(entry, { ban: ['headers'], use: ['globals'] });
        } catch(compileError) {
            // An unfinished entry waits for its next line.
            if(compileError instanceof SyntaxError && /Unexpected end of input|Unterminated (template literal|comment)/.test(compileError.message))
                continue entries;

            say(compileError instanceof SyntaxError && typeof compileError.line == 'number' ? errorPointer(compileError) : "Uncaught " + compileError.name + ": " + compileError.message);
            entry = '';

            continue entries;
        }

        code = String(compiled.output);
        body = compiled.abstractSyntaxTree.body;

        if(showES3)
            say(dim + code.replace(/^var (\w*\$+) = baseline(, \1\w+ = [^,;]+)*(, |;\s*)/, function($0, $1, $2, $3, $$, $_) {
                return $3 === ', ' ? 'var ' : '';
            }) + plain);

        try {
            loadHelpersFor(entry);
            value = baseline.globalEval(code);
            baseline.drain();

            if(body.length === 0 || body[body.length - 1].type !== 'ExpressionStatement')
                value = void null;

            say(inspect != null ? inspect(value, { colors: colors }) : String(value));
        } catch(runError) {
            say("Uncaught " + (runError != null && runError.name != null ? runError.name + ": " + runError.message : String(runError)));
        }

        entry = '';
    } // :entries
}

// //highlight prints the file and ends the run, whatever other switches came with it.
if(xscriptOptions.highlight && WScript.Arguments.length > 0) {
    try {
        highlightFile(fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0)), xscriptOptions.lines);
    } catch(highlightError) {
        reportUncaught(highlightError);
    }

    WScript.Quit(runFailed ? 1 : 0);
}

if(xscriptOptions.logo)
    say(logograph(colorsWanted()) + "\nBaseline Version " + logoVersion() + "\nCreated by Ephellon Grey. All rights reserved.\n");

// //repl reads from the console, and takes no file.
if(xscriptOptions.repl) {
    if(WScript.Arguments.length > 0 || /wscript\.exe$/i.test(WScript.FullName)) {
        reportUncaught(new Error(WScript.Arguments.length > 0 ? "//repl reads code from the console; it takes no file" : "//repl reads code from a console, which wscript has none of"));
        WScript.Quit(interactive ? 1 : 0);
    }

    repl();
    WScript.Quit(0);
}

if(xscriptOptions.help || WScript.Arguments.length < 1) {
    printUsage();
    WScript.Quit(xscriptOptions.help ? 0 : 1);
}

var target   = fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0))
    , compiled = null;

try {
    if(xscriptOptions.debug && xscriptOptions.compile)
        throw new Error("//debugger runs a file as it is; leave out //C");

    if(xscriptOptions.stats && !xscriptOptions.compile)
        throw new Error("//Stats says how compiling went; add //C");

    if(xscriptOptions.cache && xscriptOptions.compile)
        throw new Error("//Cache keeps the copies of an ordinary run; //C writes them to dist instead");

    if(xscriptOptions.cache && xscriptOptions.debug)
        throw new Error("//debugger runs a file as it is; leave out //Cache");

    if(xscriptOptions.stats && xscriptOptions.component)
        throw new Error("//Stats counts what //C compiles; //C:wsc makes a component instead");

    if(xscriptOptions.compile) {
        if(xscriptOptions.run && fileSystem.FolderExists(target))
            throw new Error("//C //R compiles one file, then runs it; " + target + " is a folder");

        if(/\.wsf$/i.test(target))
            throw new Error("//C compiles .js files; a .wsf file runs as it is: xscript " + fileSystem.GetFileName(target));

        if(xscriptOptions.component && fileSystem.FolderExists(target))
            throw new Error("//C:wsc compiles one module into a component; " + target + " is a folder");

        if(xscriptOptions.component) {
            compileComponent(target);
            xscriptOptions.run = false;
        } else {
            compiled = compileTarget(target)
        }
    }

    if(xscriptOptions.debug)
        debugTarget(target);
    else if(xscriptOptions.run)
        runFile(compiled || target);
} catch(runError) {
    reportUncaught(runError);
}

// cscript itself exits with 0 even after an error; under //B, so does xscript.
if(interactive && (runFailed || baseline.uncaughtErrors() > 0))
    WScript.Quit(1);
