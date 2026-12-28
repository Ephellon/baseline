// coverage-probe.js
// Loaded ahead of an instrumented copy of baseline.js, as part of the same file;
// tests/tools/coverage.js builds the copy. In the copy, the runtime functions
// that become built-ins start with COVERAGE_hit(SITE, arguments.callee), and
// install() and runtime.defineAccessor() report each property they define to
// COVERAGE_install. COVERAGE_loaded() runs after the copy, so the runtime's own
// set-up calls are not counted. Nor are calls made while the compiler's front
// end runs (the copy wraps parse, analyze and the rest in COVERAGE_pause) or
// while the harness's log() formats a line: they do not come from the program.
//
// Two environment variables steer it:
//   BL_COVERAGE_TABLE  written once the copy has loaded: one line per property
//                      the runtime installed, as NUMBER TAB SITE TAB KIND TAB
//                      SAME TAB NAME TAB VALUE (SAME is the first entry holding
//                      the same function, so aliases share their evidence;
//                      VALUE describes a data property's value)
//   BL_COVERAGE_FILE   appended with an entry's NUMBER the first time its
//                      function runs
//
// Everything here runs as global code, as the build after it does.

var COVERAGE_entries   = []
    , COVERAGE_sites   = []
    , COVERAGE_ready   = false
    , COVERAGE_paused  = 0
    , COVERAGE_global  = this
    , COVERAGE_source  = Function.prototype.toString
    , COVERAGE_string  = String
    , COVERAGE_site    = /COVERAGE_hit\((\d+),/
    , COVERAGE_natives = ['Object', 'Function', 'Array', 'String', 'Boolean', 'Number', 'Math', 'Date', 'RegExp', 'Error', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError'];

/*
 * COVERAGE_variable
 * One variable of this process's environment, or '' when it is not set.
 */
function COVERAGE_variable(name /*:string*/) /*:string*/ {
    return COVERAGE_string(new ActiveXObject("WScript.Shell").Environment("PROCESS").Item(name));
}

/*
 * COVERAGE_append
 * Appends one line to a file, opening and closing it each time, so nothing is
 * lost when the host quits.
 */
function COVERAGE_append(path /*:string*/, line /*:string*/) /*:void*/ {
    var stream = new ActiveXObject("Scripting.FileSystemObject").OpenTextFile(path, 8, true);

    stream.WriteLine(line);
    stream.Close();
}

/*
 * COVERAGE_install
 * Records a property the runtime defines while it loads. A function's site is
 * read from its own source text, where the instrumented copy put it; a
 * function without one is JScript's own.
 */
function COVERAGE_install(object /*:object*/, key /*:string*/, value /*:any*/, kind /*:string*/) /*:void*/ {
    var entry, match;

    if(COVERAGE_ready || (kind !== 'value' && value == null))
        return;

    entry = { object: object, key: key, value: value, kind: kind, site: -1, hit: false };

    if(typeof value === 'function') {
        match = COVERAGE_site.exec(COVERAGE_source.call(value));

        if(match != null) {
            entry.site = +match[1];
            (COVERAGE_sites[entry.site] || (COVERAGE_sites[entry.site] = [])).push(COVERAGE_entries.length);
        } else {
            entry.kind = 'native'
        }
    } else if(kind === 'value') {
        entry.kind = 'data'
    }

    COVERAGE_entries.push(entry);
}

/*
 * COVERAGE_hit
 * Called first in every instrumented function. Each entry holding that
 * function is written out the first time it runs after the copy has loaded.
 */
function COVERAGE_hit(site /*:number*/, callee /*:function*/) /*:void*/ {
    var list = COVERAGE_sites[site]
        , path;

    if(false
        || !COVERAGE_ready
        || COVERAGE_paused > 0
        || list == null
    )
        return;

    list: for(var index = 0; index < list.length; ++index) {
        if(COVERAGE_entries[list[index]].value !== callee || COVERAGE_entries[list[index]].hit)
            continue list;

        COVERAGE_entries[list[index]].hit = true;
        path = COVERAGE_variable('BL_COVERAGE_FILE');

        if(path)
            COVERAGE_append(path, COVERAGE_string(list[index]));
    }
}

/*
 * COVERAGE_pause
 * Runs a function with counting paused, passing its receiver and arguments.
 */
function COVERAGE_pause(fn /*:function*/, self /*:any*/, args /*:object*/) /*:any*/ {
    ++COVERAGE_paused;

    try {
        return fn.apply(self, args);
    } finally {
        --COVERAGE_paused;
    }
}

/*
 * COVERAGE_label
 * How a key reads after its owner's name: `.name`, `[Symbol.name]`, or null for
 * the runtime's own hidden keys.
 */
function COVERAGE_label(key /*:string*/) /*:?string*/ {
    if(key.indexOf('\x01sym\x01') === 0)
        return '[' + key.slice(key.indexOf('\x01', 5) + 1) + ']';

    if(key.charCodeAt(0) === 1 /* '\x01' */)
        return null;

    return /^[A-Za-z_$][\w$]*$/.test(key) ? '.' + key : '["' + key + '"]';
}

/*
 * COVERAGE_names
 * Names every object the entries reach, as the spec writes them: a global by
 * its key, a constructor's prototype as `Name.prototype`, a value by its
 * owner's name and key, an otherwise unnamed prototype by its
 * Symbol.toStringTag (`%ArrayIteratorPrototype%`), and an unreached
 * constructor by its own name (`%TypedArray%`). Returns [object, name] pairs.
 */
function COVERAGE_names() /*:Array*/ {
    var named   = []
        , changed = true
        , entry, owner, label, tag;

    function nameOf(object) {
        named: for(var index = 0; index < named.length; ++index)
            if(named[index][0] === object)
                return named[index][1];

        return null;
    }

    /*
     * give
     * Names an object by where it was found, unless it is a primitive or has a name
     * already, and its prototype after it.
     */
    function give(object, name) {
        if(false
            || object == null
            || (typeof object !== 'object' && typeof object !== 'function')
            || nameOf(object) != null
        )
            return;

        named.push([object, name]);
        changed = true;

        if(typeof object === 'function' && object.prototype != null)
            give(object.prototype, name + '.prototype');
    }

    coverage_entries: for(var index = 0; index < COVERAGE_entries.length; ++index)
        if(COVERAGE_entries[index].object === COVERAGE_global && COVERAGE_label(COVERAGE_entries[index].key) != null)
            give(COVERAGE_entries[index].value, COVERAGE_entries[index].key);

    coverage_natives: for(index = 0; index < COVERAGE_natives.length; ++index)
        give(COVERAGE_global[COVERAGE_natives[index]], COVERAGE_natives[index]);

    looping: while(changed) {
        changed = false;

        coverage_entries: for(index = 0; index < COVERAGE_entries.length; ++index) {
            entry = COVERAGE_entries[index];
            owner = nameOf(entry.object);
            label = COVERAGE_label(entry.key);

            if(true
                && owner != null
                && label != null
                && entry.kind === 'data'
            )
                give(entry.value, owner + label);
        }

        if(changed)
            continue looping;

        coverage_entries: for(index = 0; index < COVERAGE_entries.length; ++index) {
            entry = COVERAGE_entries[index];
            tag   = COVERAGE_label(entry.key) === '[Symbol.toStringTag]' ? entry.value : null;

            if(typeof tag === 'string' && nameOf(entry.object) == null) {
                give(entry.object, '%' + tag.replace(/ /g, '') + 'Prototype%');

                break coverage_entries;
            }
        }

        if(changed)
            continue looping;

        // A constructor that no global holds goes by its own name, as the spec
        // writes an intrinsic (%TypedArray%), and its prototype after it.
        coverage_entries: for(index = 0; index < COVERAGE_entries.length; ++index) {
            entry = COVERAGE_entries[index];

            if(true
                && typeof entry.object === 'function'
                && nameOf(entry.object) == null
                && typeof entry.object.name === 'string'
                && entry.object.name !== ''
            ) {
                give(entry.object, '%' + entry.object.name + '%');

                break coverage_entries;
            }
        }
    }

    return named;
}

/*
 * COVERAGE_value
 * A data entry's value as TYPE:TEXT, so tests/tools/coverage.js can compare it
 * with Node's: a string URI-encoded, -0 kept, a Symbol by its description, an
 * object or function by its type alone. Empty for any other entry.
 */
function COVERAGE_value(entry /*:object*/) /*:string*/ {
    var value = entry.value;

    if(entry.kind !== 'data')
        return '';

    if(true
        && value !== null
        && typeof value === 'object'
        && typeof value.key === 'string'
        && value.key.indexOf('\x01sym\x01') === 0
    )
        return 'symbol:' + encodeURIComponent(COVERAGE_string(value.description));

    if(typeof value === 'string')
        return 'string:' + encodeURIComponent(value);

    if(typeof value === 'number')
        return 'number:' + (value === 0 && 1 / value < 0 ? '-0' : COVERAGE_string(value));

    return value === null || typeof value === 'object' || typeof value === 'function' ? typeof value : typeof value + ':' + COVERAGE_string(value);
}

/*
 * COVERAGE_table
 * Writes the table of entries: NUMBER, SITE, KIND, SAME, NAME and VALUE per
 * line.
 */
function COVERAGE_table(path /*:string*/) /*:void*/ {
    var named = COVERAGE_names()
        , lines = []
        , entry, owner, label, same;

    coverage_entries: for(var index = 0; index < COVERAGE_entries.length; ++index) {
        entry = COVERAGE_entries[index];
        owner = entry.object === COVERAGE_global ? '' : null;
        label = COVERAGE_label(entry.key);
        same  = index;

        named: for(var other = 0; owner == null && other < named.length; ++other)
            if(named[other][0] === entry.object)
                owner = named[other][1];

        inner_coverage_entries: for(other = 0; other < index && typeof entry.value === 'function'; ++other)
            if(COVERAGE_entries[other].value === entry.value) {
                same = other;

                break inner_coverage_entries;
            }

        lines.push([index, entry.site, entry.kind, same, label == null ? '(hidden)' : owner == null ? '?' + label : (owner + label).replace(/^\./, ''), COVERAGE_value(entry)].join('\t'));
    }

    COVERAGE_append(path, lines.join('\r\n'));
}

/*
 * COVERAGE_loaded
 * Runs once the copy has loaded: the table is written if it was asked for
 * (the naming calls the build's string methods, so before counting starts),
 * and from then on calls count, except inside the harness's log().
 */
function COVERAGE_loaded() /*:void*/ {
    var path = COVERAGE_variable('BL_COVERAGE_TABLE')
        , harnessLog;

    if(path)
        COVERAGE_table(path);

    if(typeof COVERAGE_global.log === 'function') {
        harnessLog = COVERAGE_global.log;

        COVERAGE_global.log = function() {
            return COVERAGE_pause(harnessLog, this, arguments);
        };
    }

    COVERAGE_ready = true;
}
