// debug-check.js
// Checks the interpreter's debug core (baseline.debug, baseline.js section 8m)
// with scripted controllers: where a program stops and why, stepping in, over
// and out, breakpoints (one stop per line, conditions, paths without case),
// `debugger;`, stops at throws (once for a value rethrown out of a call), a
// pause asked for from poll(), the call stack, scopes, evaluation in a frame,
// imported modules, eval code, and detaching. A program started without a
// debugger attached never stops.
//
// Usage: node tests/tools/debug-check.js

'use strict';

const load = require('./load');

// Scripts baseline.eval runs share one realm, so each session loads its own.
let baseline = null, debug = null;

function fresh() {
    baseline = load().baseline;
    debug = baseline.debug;
}

let checked = 0, failures = 0;

/*
 * check
 * Compares one case's log with the expected lines.
 */
function check(label, actual, expected) {
    ++checked;

    if(JSON.stringify(actual) === JSON.stringify(expected)) {
        console.log('ok    ' + label);

        return;
    }

    ++failures;
    console.log('FAIL  ' + label);
    console.log('      expected ' + JSON.stringify(expected));
    console.log('      got      ' + JSON.stringify(actual));
}

/*
 * where
 * One stop as a line of the log: why, then the frames as name@line.
 */
function where(event) {
    return event.reason + ' ' + event.frames.map((frame) => frame.name + '@' + frame.line).join(' < ');
}

/*
 * session
 * Runs a program under a controller that logs each stop, lets `look` add lines
 * from the event, and answers with the next of `actions` (then 'continue').
 * Returns the log, and the program's value or error last.
 */
function session(source, options) {
    const log = [], actions = (options.actions || []).slice();

    fresh();

    if(options.prepare)
        options.prepare(baseline);

    debug.attach({
        paused(event) {
            log.push(where(event));

            if(options.look)
                options.look(event, log);

            return actions.length ? actions.shift() : 'continue';
        },
        poll: options.poll
    }, { pauseOnEntry: !!options.entry });

    for(const [path, line, condition] of options.breakpoints || [])
        debug.setBreakpoint(path, line, condition);

    if(options.exceptions)
        debug.pauseOnExceptions(true);

    try {
        log.push('= ' + String(baseline.eval(source, Object.assign({ path: options.path || 'C:\\test\\main.js' }, options.eval || {}))));
    } catch(error) {
        log.push('! ' + (error && error.message !== undefined ? error.message : String(error)));
    } finally {
        debug.detach();
    }

    return log;
}

const PROGRAM = [
    'let total = 0;',                   // 1
    'function add(a, b) {',             // 2
    '    const sum = a + b;',           // 3
    '    return sum;',                  // 4
    '}',                                // 5
    'for(const n of [1, 2]) {',         // 6
    '    total = add(total, n);',       // 7
    '}',                                // 8
    'debugger;',                        // 9
    'total;'                            // 10
].join('\n');

// Stepping from the first statement: over skips the function declaration, into
// enters the loop and then add, out leaves add for the loop's next turn.
check('entry, then over, into, into, out, continue to debugger;', session(PROGRAM, {
    entry: true,
    actions: ['over', 'into', 'into', 'out', 'continue', 'continue']
}), [
    'entry (script)@1',
    'step (script)@6',
    'step (script)@7',
    'step add@3 < (script)@7',
    'step (script)@7',
    'debugger (script)@9',
    '= 3'
]);

check('over steps past a call', session(PROGRAM, {
    entry: true,
    actions: ['over', 'over', 'over', 'over', 'over', 'over']
}), [
    'entry (script)@1',
    'step (script)@6',
    'step (script)@7',
    'step (script)@7',
    'debugger (script)@9',
    'step (script)@10',
    '= 3'
]);

check('a breakpoint stops each call', session(PROGRAM, {
    breakpoints: [['C:\\test\\main.js', 4]],
    look: (event, log) => event.frames[0].name === 'add' && log.push('  sum ' + event.evaluate(0, 'sum'))
}), ['breakpoint add@4 < (script)@7', '  sum 1', 'breakpoint add@4 < (script)@7', '  sum 3', 'debugger (script)@9', '= 3']);

check('a condition, and a path in another case', session(PROGRAM, {
    breakpoints: [['c:\\TEST\\MAIN.JS', 4, 'sum > 2']]
}), ['breakpoint add@4 < (script)@7', 'debugger (script)@9', '= 3']);

check('a condition that throws does not stop', session(PROGRAM, {
    breakpoints: [['C:\\test\\main.js', 4, 'nothing.here']]
}), ['debugger (script)@9', '= 3']);

check('a line stops once, at its first statement', session('let n = 0;\nn += 1; n += 2; n += 3;\nn;', {
    breakpoints: [['C:\\test\\main.js', 2]]
}), ['breakpoint (script)@2', '= 6']);

check('a for loop stops once at its head, not again at its let', session('let n = 0;\nfor(let i = 0; i < 2; ++i)\n    n += i;\nn;', {
    entry: true,
    actions: ['into', 'into', 'into', 'into']
}), ['entry (script)@1', 'step (script)@2', 'step (script)@3', 'step (script)@3', 'step (script)@4', '= 1']);

check('a line in a loop stops at each turn',session('let n = 0;\nfor(let i = 0; i < 3; ++i)\n    n += i;\nn;', {
    breakpoints: [['C:\\test\\main.js', 3]],
    look: (event, log) => log.push('  i ' + event.evaluate(0, 'i'))
}), ['breakpoint (script)@3', '  i 0', 'breakpoint (script)@3', '  i 1', 'breakpoint (script)@3', '  i 2', '= 3']);

// Scopes: the innermost function's locals, `this`, a let not yet reached, the
// closure it keeps, then the script and global scopes.
check('scopes of a closure', session([
    'const label = "top";',
    'function outer(secret) {',
    '    return function inner(x) {',
    '        debugger;',
    '        let later = 1;',
    '        return secret + x + later;',
    '    };',
    '}',
    'outer(40)(2);'
].join('\n'), {
    look: (event, log) => {
        for(const scope of event.scopes(0)) {
            const names = scope.variables
                ? scope.variables.filter((variable) => variable.name !== 'this').map((variable) => variable.name + (variable.uninitialized ? ' (uninitialized)' : '=' + variable.value)).sort().join(' ')
                : '(object)';

            log.push('  ' + scope.kind + (scope.name ? ' ' + scope.name : '') + ': ' + names);
        }
    }
}), [
    'debugger inner@4 < (script)@9',
    '  local inner: later (uninitialized) x=2',
    '  closure outer: secret=40',
    '  script: label=top',
    '  global: (object)',
    '= 43'
]);

check('evaluate in a caller\'s frame, and source()', session(PROGRAM, {
    breakpoints: [['C:\\test\\main.js', 3]],
    actions: ['continue'],
    look: (event, log) => {
        if(log.length === 1)
            log.push('  in add: a + b = ' + event.evaluate(0, 'a + b') + ', in the script: n = ' + event.evaluate(1, 'n') + ', line 9: ' + event.source(1).split('\n')[8]);
    }
}), ['breakpoint add@3 < (script)@7', '  in add: a + b = 1, in the script: n = 1, line 9: debugger;', 'breakpoint add@3 < (script)@7', 'debugger (script)@9', '= 3']);

check('an evaluation that throws reaches the controller', session(PROGRAM, {
    entry: true,
    look: (event, log) => {
        if(event.reason !== 'entry')
            return;

        try {
            event.evaluate(0, 'missing.name');
        } catch(error) {
            log.push('  ' + error.name);
        }
    }
}), ['entry (script)@1', '  ReferenceError', 'debugger (script)@9', '= 3']);

check('the event is spent once the program goes on', (() => {
    let kept = null;
    const log = session(PROGRAM, { entry: true, look: (event) => { kept = event; } });

    try {
        kept.evaluate(0, 'total');
        log.push('still readable');
    } catch(error) {
        log.push(error.message);
    }

    return log;
})(), ['entry (script)@1', 'debugger (script)@9', '= 3', 'The program is no longer stopped here']);

// Throws: each stops once, before it unwinds, a value rethrown out of a call
// included; a caught one goes on.
check('stops at throws', session([
    'function fail() {',
    '    throw new Error("inner");',
    '}',
    'let seen = [];',
    'try { fail(); } catch(error) { seen.push(error.message); }',
    'try { throw 7; } catch(error) { seen.push(error); }',
    'seen.join();'
].join('\n'), {
    exceptions: true,
    look: (event, log) => log.push('  ' + (event.exception && event.exception.message !== undefined ? event.exception.message : event.exception))
}), ['exception fail@2 < (script)@5', '  inner', 'exception (script)@6', '  7', '= inner,7']);

check('a pause asked for from poll()', (() => {
    let polls = 0;

    return session('let n = 0;\nfor(let i = 0; i < 3000; ++i)\n    n += 1;\nn;', {
        poll: () => {
            if(++polls === 1)
                debug.pause();
        },
        look: (event, log) => log.push('  n ' + event.evaluate(0, 'n') + ', polls ' + polls)
    });
})(), ['pause (script)@3', '  n 997, polls 1', '= 3000']);

check('eval code steps as (eval), with no file', session('function run() {\n    return eval("let a = 2;\\na * 3;");\n}\nrun();', {
    breakpoints: [['C:\\test\\main.js', 2]],
    actions: ['into', 'into', 'continue']
}), ['breakpoint run@2 < (script)@4', 'step (eval)@1 < run@2 < (script)@4', 'step (eval)@2 < run@2 < (script)@4', '= 6']);

// An imported module stops in its own file, and the call stack crosses files.
check('a breakpoint in an imported module', session('import { twice } from "./lib.js";\nconst four = twice(2);\nfour;', {
    eval: { use: ['module'] },
    prepare: (baseline) => {
        baseline.loader = (path) => {
            if(path === 'C:\\test\\lib.js')
                return 'export function twice(n) {\n    return n * 2;\n}\n';

            throw new Error('no file ' + path);
        };
    },
    breakpoints: [['C:\\test\\lib.js', 2]],
    look: (event, log) => {
        log.push('  files ' + event.frames.map((frame) => frame.path.replace(/^.*\\/, '')).join(' < '));
        log.push('  scripts ' + debug.scripts().map((script) => script.path.replace(/^.*\\/, '')).sort().join(' '));
    }
}), ['breakpoint twice@2 < (module)@2', '  files lib.js < main.js', '  scripts lib.js main.js', '= 4']);

check('a controller that throws is detached, and the program runs on', (() => {
    const log = session(PROGRAM, { entry: true, look: () => { throw new Error('a bug in the controller'); } });

    log.push('failure ' + debug.failure.message + ', attached ' + debug.attached());

    return log;
})(), ['entry (script)@1', '= 3', 'failure a bug in the controller, attached false']);

check('detach from paused() runs the rest freely', session(PROGRAM, {
    entry: true,
    look: () => debug.detach()
}), ['entry (script)@1', '= 3']);

check('a program started with no debugger never stops', (() => {
    const log = [];

    fresh();
    log.push('attached ' + debug.attached());
    log.push('= ' + baseline.eval('debugger;\nlet n = 1;\nn + 1;', { path: 'C:\\test\\plain.js' }));

    return log;
})(), ['attached false', '= 2']);

check('functionInfo: what an interpreted function was made from', (() => {
    fresh();

    const made = baseline.eval('[function* walk(a, { b } = {}) {}, async (x) => x, class Shop { constructor(name) {} }, class Plain {}, Math.max];', { path: 'C:\\test\\kinds.js' });

    return made.map((fn) => {
        const info = debug.functionInfo(fn);

        return info === null ? 'null' : `${info.name} ${info.kind}${info.async ? ' async' : ''}${info.generator ? ' generator' : ''} (${info.params}) ${info.line === null ? 'no place' : info.path.replace(/^.*\\/, '') + ':' + info.line + ':' + info.column}`;
    });
})(), ['walk normal generator (a, { b } = {}) kinds.js:1:2', '(anonymous) arrow async (x) kinds.js:1:36', 'Shop class (name) kinds.js:1:65', 'Plain class () no place', 'null']);

check('attach refuses a controller without paused()', (() => {
    try {
        debug.attach({});

        return ['attached'];
    } catch(error) {
        return [error.name];
    }
})(), ['TypeError']);

console.log(failures ? `${failures} of ${checked} debug checks failed` : `all ${checked} debug checks pass`);
process.exitCode = failures ? 1 : 0;
