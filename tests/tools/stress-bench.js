// stress-bench.js
// Times the stress fixtures (tests/fixtures/stress) under JScript: how long
// baseline takes to compile each one, to run what it compiled, and to run the
// source under baseline.eval, as the best of several rounds. Each round of each
// mode runs in a cscript process of its own, so no mode inherits another's
// caches, and baseline.eval meets each Script once, as the spec requires (a
// second run of a top-level const would be a redeclaration). Whether a run is
// right is tests/run.js's job; this tool counts the log() calls of each mode so
// a run that stopped early shows.
//
// Usage: cscript //nologo tests\tools\stress-bench.js [--repeat=N] [--filter=TEXT]
//            [--group=NAME] [--baseline=PATH]
//   --repeat    rounds per fixture and mode (default 3); the best is shown
//   --filter    only fixtures whose name contains TEXT
//   --group     another fixture group, such as corpus (default stress)
//   --baseline  another build of baseline.js to time
//
// Inside a round (--child=MODE FILE, which the tool passes itself) the fixture's
// log() only counts, and the timers and promise jobs it leaves are drained
// inside the timing. Everything a round evaluates runs as global code, so the
// fixture's declarations are globals, as under tests/harness/wsh-host.js.

var benchShell     = new ActiveXObject("WScript.Shell")
    , benchFiles     = new ActiveXObject("Scripting.FileSystemObject")
    , benchFolder    = benchFiles.GetParentFolderName(WScript.ScriptFullName)
    , benchOptions   = { repeat: 3, filter: '', group: 'stress', baseline: benchFolder + '\\..\\..\\baseline.js', child: null, file: null }
    , benchLines     = 0
    , benchLoaded    = 0
    , benchCompiled  = 0
    , benchStart     = 0
    , benchCode      = ''
    , benchOutput    = ''
    , benchWrapped   = false;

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
 * readOptions
 * Fills benchOptions from the command line: --name=value pairs, and the
 * fixture's path after --child.
 */
function readOptions() /*:void*/ {
    arguments_list: for(var index = 0; index < WScript.Arguments.length; ++index) {
        var argument = WScript.Arguments.Item(index)
            , match    = /^--(\w+)=(.*)$/.exec(argument);

        if(match == null)
            benchOptions.file = argument;
        else if(match[1] === 'repeat')
            benchOptions.repeat = Math.max(1, parseInt(match[2], 10) || 1);
        else if(match[1] in benchOptions)
            benchOptions[match[1]] = match[2];
        else
            throw new Error("Unknown option --" + match[1]);
    }
}

/*
 * directives
 * The fixture's directives, from its first lines (tests/README.md).
 */
function directives(code /*:string*/) /*:object*/ {
    var head = code.split('\n').slice(0, 5).join('\n');

    return {
        skip:     /^\/\/ @(module|expect-error|compile-only)/m.test(head),
        evalOnly: /^\/\/ @eval-only/m.test(head),
        compiled: /^\/\/ @compiled-only/m.test(head),
        wrapped:  /^\/\/ @wrapped/m.test(head)
    };
}

/*
 * runRound
 * Runs one round in a process of its own and reads back what it measured:
 * { load, compile, run, lines } in milliseconds, or { error }.
 */
function runRound(mode /*:string*/, file /*:string*/) /*:object*/ {
    // cscript's own //T stops a round that never ends.
    var command = '"' + WScript.FullName + '" //nologo //T:120 "' + WScript.ScriptFullName + '" --child=' + mode + ' --baseline="' + benchOptions.baseline + '" "' + file + '"'
        , process = benchShell.Exec(command)
        , text    = process.StdOut.ReadAll()    // returns once the round's process closes it
        , match;

    while(process.Status === 0)
        WScript.Sleep(5);

    match = /@@result load=(\d+) compile=(\d+) run=(\d+) lines=(\d+)/.exec(text);

    if(match == null)
        return { error: (/@@error (.*)/.exec(text) || [null, 'no result: ' + text.replace(/\s+/g, ' ').slice(0, 80)])[1] };

    return { load: +match[1], compile: +match[2], run: +match[3], lines: +match[4] };
}

/*
 * best
 * The fastest of a fixture's rounds in one mode, or the first error.
 */
function best(rounds /*:Array*/) /*:object*/ {
    var fastest = null;

    rounds: for(var index = 0; index < rounds.length; ++index) {
        if(rounds[index].error != null)
            return rounds[index];

        if(fastest == null || rounds[index].compile + rounds[index].run < fastest.compile + fastest.run)
            fastest = rounds[index];
    }

    return fastest;
}

/*
 * column
 * Pads a cell to a width: text to the left, numbers to the right.
 */
function column(value /*:any*/, width /*:number*/) /*:string*/ {
    var text   = String(value)
        , spaces = new Array(Math.max(0, width - text.length) + 1).join(' ');

    return typeof value === 'number' ? spaces + text : text + spaces;
}

/*
 * report
 * Times every fixture of the group in both modes and prints the table.
 */
function report() /*:void*/ {
    var folder  = benchFolder + '\\..\\fixtures\\' + benchOptions.group
        , names   = []
        , loads   = []
        , totals  = { compile: 0, compiled: 0, evaluated: 0 }
        , files   = new Enumerator(benchFiles.GetFolder(folder).Files);

    looping: for(; !files.atEnd(); files.moveNext())
        if(/\.esx\.js$/.test(files.item().Name) && files.item().Name.indexOf(benchOptions.filter) >= 0)
            names.push(files.item().Name);

    names.sort();
    WScript.Echo(benchOptions.group + ' fixtures, ' + (benchOptions.repeat === 1 ? 'one round' : 'best of ' + benchOptions.repeat + ' rounds') + ', in milliseconds');
    WScript.Echo(column('fixture', 24) + column('lines', 7) + column('compile', 9) + column('compiled', 10) + column('eval', 8) + '  eval/compiled');

    names: for(var index = 0; index < names.length; ++index) {
        var file    = folder + '\\' + names[index]
            , flags   = directives(readText(file))
            , rounds  = { compiled: [], evaluated: [] }
            , name    = names[index].replace(/\.esx\.js$/, '');

        if(flags.skip) {
            WScript.Echo(column(name, 24) + '(not timed: a module, or never run)');

            continue names;
        }

        rounds: for(var round = 0; round < benchOptions.repeat; ++round) {
            if(!flags.evalOnly)
                rounds.compiled.push(runRound('compiled', file));

            if(!flags.compiled)
                rounds.evaluated.push(runRound('eval', file));
        }

        var compiled  = flags.evalOnly ? null : best(rounds.compiled)
            , evaluated = flags.compiled ? null : best(rounds.evaluated)
            , line      = column(name, 24);

        kinds: for(var kind in rounds)
            rounds: for(round = 0; round < rounds[kind].length; ++round)
                if(rounds[kind][round].load != null)
                    loads.push(rounds[kind][round].load);

        if((compiled && compiled.error) || (evaluated && evaluated.error)) {
            WScript.Echo(line + 'error: ' + (compiled && compiled.error || evaluated.error));

            continue names;
        }

        line += column(compiled && evaluated && compiled.lines !== evaluated.lines ? compiled.lines + '/' + evaluated.lines : (compiled || evaluated).lines, 7);
        line += column(compiled ? compiled.compile : '-', 9) + column(compiled ? compiled.run : '-', 10) + column(evaluated ? evaluated.run : '-', 8);

        if(compiled && evaluated)
            line += '  ' + (evaluated.run / Math.max(compiled.run, 1)).toFixed(1) + 'x';

        totals.compile   += compiled ? compiled.compile : 0;
        totals.compiled  += compiled ? compiled.run : 0;
        totals.evaluated += evaluated ? evaluated.run : 0;
        WScript.Echo(line);
    }

    loads.sort(function(a, b) { return a - b; });
    WScript.Echo(column('total', 31) + column(totals.compile, 9) + column(totals.compiled, 10) + column(totals.evaluated, 8));
    WScript.Echo('baseline.js loads in ' + loads[0] + ' ms at best, ' + loads[loads.length >> 1] + ' ms as the median (' + loads.length + ' rounds)');
}

readOptions();

if(benchOptions.child == null) {
    report();
    WScript.Quit(0);
}

// One round, as global code: its evals declare the fixture's names globally.
var log = function() {
    ++benchLines;
};

benchCode    = readText(benchOptions.file);
benchWrapped = directives(benchCode).wrapped;
benchOutput  = readText(benchOptions.baseline);
benchStart   = new Date().getTime();
eval(benchOutput);
benchLoaded  = new Date().getTime() - benchStart;

try {
    if(benchOptions.child === 'eval') {
        benchStart = new Date().getTime();
        baseline.eval(benchCode);
        baseline.drain();
    } else {
        benchStart    = new Date().getTime();
        benchOutput   = String(baseline(benchCode).output);
        benchCompiled = new Date().getTime() - benchStart;
        benchStart    = new Date().getTime();

        if(benchWrapped)
            (function() { eval(benchOutput); })();
        else
            eval(benchOutput);

        baseline.drain();
    }
} catch(benchError) {
    WScript.Echo('@@error ' + (benchError && benchError.name) + ': ' + (benchError && (benchError.message || benchError.description)));
    WScript.Quit(0);
}

WScript.Echo('@@result load=' + benchLoaded + ' compile=' + benchCompiled + ' run=' + (new Date().getTime() - benchStart) + ' lines=' + benchLines);
