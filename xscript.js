/**
 * @file xscript.js runs or compiles a modern JavaScript file on Windows Script Host.
 * Call it through xscript.bat, which takes cscript's switches as well as its own:
 *
 *     xscript hello.js [arguments]    runs it
 *     xscript //C app                 compiles every .js file in app, into app\dist
 *     xscript //C //R app\main.js     compiles one file, then runs the compiled copy
 *     xscript //Job:main tools.wsf    runs a job of a Windows Script File (see runWsf)
 *
 * `xscript //?` lists the switches. run.js and compile.js call this file too,
 * for the commands they have always taken: `cscript //nologo run.js hello.js`
 * and `cscript //nologo compile.js app`.
 * Keep it next to baseline.js.
 *
 * A file runs as a module, so it can import other files and use `await` at its top level.
 * A file that compiling made runs at JScript's own speed; any other file is interpreted.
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

// This must stay at the top level of the script, not inside a function:
// only there does eval make baseline a global,
// since JScript runs eval in its caller's scope.
eval(fileSystem.OpenTextFile(here + "\\baseline.js").ReadAll());

/**
 * The switches this run was given: by run.js or compile.js (`XSCRIPT_ENTRY`),
 * or by xscript.bat (`XSCRIPT_OPTIONS`).
 *
 * @returns {object} `{ compile, run, logo, help }`, each a boolean, and `job`,
 *     the job //Job names, or null
 */
function readOptions() /*:object*/ {
    var options = { compile: false, run: true, logo: false, help: false, job: null }
        , environment, given;

    if(typeof XSCRIPT_ENTRY == 'string') {
        options.compile = (XSCRIPT_ENTRY === 'compile');
        options.run     = !options.compile;

        return options;
    }

    environment = new ActiveXObject("WScript.Shell").Environment("Process");
    given       = String(environment("XSCRIPT_OPTIONS")).split(/\s+/);

    try {
        environment.Remove("XSCRIPT_OPTIONS");
    } catch(notSet) {
        // It was not set: xscript.js was run without xscript.bat.
    }

    for(var index = 0; index < given.length; ++index)
        switch(given[index].toUpperCase()) {
            case '//C': options.compile = true; break;
            case '//R': options.run = true; break;
            case '//LOGO': options.logo = true; break;
            case '//NOLOGO': options.logo = false; break;
            case '//?': options.help = true; break;
            default:
                if(/^\/\/JOB:/i.test(given[index]))
                    options.job = given[index].slice(6);
        }

    // //C alone compiles; //R comes back with it only when it was given too.
    if(options.compile)
        options.run = /(^|\s)\/\/R(\s|$)/i.test(given.join(' '));

    return options;
}

var xscriptOptions = readOptions()
    , xscriptGlobal  = this
    , interactive  = WScript.Interactive
    , runFailed    = false;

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
    var text = "Uncaught " + (error != null && error.name != null ? error.name + ": " + error.message : String(error));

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

    if(variable('FORCE_COLOR') != null || variable('WT_SESSION') != null || variable('ConEmuANSI') === 'ON' || variable('TERM') != null)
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

    for(var index = 0; index < text.length; ++index)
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
        "    xscript //C FOLDER             compiles every .js file in it, into FOLDER\\dist",
        "    xscript //C FILE               compiles one file, into its folder's dist",
        "    xscript //C //R FILE           compiles one file, then runs the compiled copy",
        "",
        "Switches, anywhere on the line:",
        "    //B           batch mode: errors and prompts print nothing, and the exit code is 0",
        "    //C           compile instead of running",
        "    //D           turn on the script debugger for `debugger` statements",
        "    //H:WScript   run with wscript.exe (or //H:CScript, the default) for this run only",
        "    //I           interactive mode, the default",
        "    //Job:id      run this job of a .wsf file; by default, the first job with",
        "                  accent=\"esx\" scripts, or else the first job",
        "    //Logo        show the logos; //NoLogo, the default, hides them",
        "    //R           run the file, the default; with //C, run the compiled copy",
        "    //S           save the other switches given for later runs (in %APPDATA%\\xscript)",
        "    //T:nn        stop the run after nn seconds",
        "    //U           use Unicode for redirected input and output",
        "    //X           start the script in the debugger",
        "    //?           show this",
        "",
        "//E is refused: it would choose the engine for xscript itself."
    ].join("\n"));
}

/**
 * Compiles one file, as a module, into a folder.
 * The compiled copy keeps the file's name, and is written as UTF-8.
 * Its relative `script:` imports are rebased onto that folder,
 * so they still name the components beside the source.
 *
 * @param {string} path   - the file to compile
 * @param {string} folder - where the compiled copy goes
 * @returns {string} the compiled copy's path
 */
function compileFile(path /*:string*/, folder /*:string*/) /*:string*/ {
    var copy   = folder + "\\" + fileSystem.GetFileName(path)
        , output = baseline(baseline.loader(path), { use: ['module'], path: path, output: copy }).output
        , stream = new ActiveXObject("ADODB.Stream");

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.WriteText(output);
    stream.SaveToFile(copy, 2);
    stream.Close();

    WScript.Echo("compiled " + path);

    return copy;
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

    return null;
}

/**
 * Windows Script Host has no console.
 * Code that uses one without importing it gets the one in the console folder:
 * the copy compiling made, which starts faster, or else the source, interpreted.
 * The test is for the bare word, since compiled code reads `console` into a temporary
 * before it reads `log` from it.
 *
 * @param {string} source - the code about to run
 */
function loadConsoleFor(source /*:string*/) /*:void*/ {
    var consoles = here + "\\console";

    if(!/\bconsole\b/.test(source) || /console\.esx\.js/.test(source) || !fileSystem.FileExists(consoles + "\\console.esx.js"))
        return;

    if(fileSystem.FileExists(consoles + "\\dist\\console.esx.js"))
        baseline.importModule(consoles + "\\dist\\console.esx.js");
    else
        baseline.eval("import './console.esx.js';", { use: ['module'], path: consoles + "\\run.js" });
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
        var close = new RegExp("</" + element + "\\s*>", "ig"), start = tags.lastIndex, found, raw, cdata;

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

    while((tag = tags.exec(text)) != null) {
        if(tag[2] == null)
            continue;

        name       = tag[2].toLowerCase();
        attributes = readAttributes(tag[3]);
        end        = tag[1] === '/';

        if(name === 'job') {
            if(end) {
                job = null;
            } else {
                job = { id: attributes.id == null ? null : attributes.id, scripts: [], objects: [], resources: {}, references: [] };
                jobs.push(job);
            }
        } else if(job != null && !end) {
            switch(name) {
                case 'script':
                    content = tag[4] === '/' ? { text: '', line: lineAt(tag.index) } : contentOf('script');
                    job.scripts.push({ attributes: attributes, text: content.text, line: content.line });
                    break;

                case 'resource':
                    job.resources['$' + attributes.id] = tag[4] === '/' ? '' : contentOf('resource').text;
                    break;

                case 'object':
                    job.objects.push(attributes);
                    break;

                case 'reference':
                    job.references.push(attributes);
                    break;
            }
        }
    }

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
    return text.replace(/&(lt|gt|amp|quot|apos|#x[0-9a-f]+|#\d+);/gi, function(entity, name) {
        switch(name.toLowerCase()) {
            case 'lt': return '<';
            case 'gt': return '>';
            case 'amp': return '&';
            case 'quot': return '"';
            case 'apos': return "'";
        }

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

    for(var index = 0; index < jobs.length; ++index)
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

    for(var index = 0; index < job.scripts.length; ++index)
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

    for(var index = 0; index < scripts.length; ++index) {
        script   = scripts[index];
        language = script.attributes.language || '';

        if(!/^(jscript|javascript)$/i.test(language))
            throw new Error("xscript runs JavaScript; this job's script on line " + script.line + " is " + (language || "in no language"));

        if(script.attributes.src != null) {
            file = fileSystem.GetAbsolutePathName(fileSystem.BuildPath(folder, script.attributes.src));
            sources.push({ text: baseline.loader(file), path: file });
        } else {
            sources.push({ text: new Array(script.line).join("\n") + script.text, path: path });
        }
    }

    for(var index = 0; index < job.objects.length; ++index) {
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

    for(var index = 0; index < sources.length; ++index)
        loadConsoleFor(sources[index].text);

    for(var index = 0; index < sources.length; ++index)
        baseline.eval(sources[index].text, { path: sources[index].path });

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

    loadConsoleFor(source);

    // A compiled file starts with baseline's header;
    // importModule checks its hash and runs it natively.
    if(/^\/\* @baseline [0-9a-f]{16} /.test(source))
        baseline.importModule(path);
    else
        baseline.eval(source, { use: ['module'], path: path });

    baseline.drain();
}

if(xscriptOptions.logo)
    say(logograph(colorsWanted()) + "\nBaseline Version " + logoVersion() + "\nCreated by Ephellon Grey. All rights reserved.\n");

if(xscriptOptions.help || WScript.Arguments.length < 1) {
    printUsage();
    WScript.Quit(xscriptOptions.help ? 0 : 1);
}

var target   = fileSystem.GetAbsolutePathName(WScript.Arguments.Item(0))
    , compiled = null;

try {
    if(xscriptOptions.compile) {
        if(xscriptOptions.run && fileSystem.FolderExists(target))
            throw new Error("//C //R compiles one file, then runs it; " + target + " is a folder");

        if(/\.wsf$/i.test(target))
            throw new Error("//C compiles .js files; a .wsf file runs as it is: xscript " + fileSystem.GetFileName(target));

        compiled = compileTarget(target);
    }

    if(xscriptOptions.run)
        runFile(compiled || target);
} catch(runError) {
    reportUncaught(runError);
}

// cscript itself exits with 0 even after an error; under //B, so does xscript.
if(interactive && (runFailed || baseline.uncaughtErrors() > 0))
    WScript.Quit(1);
