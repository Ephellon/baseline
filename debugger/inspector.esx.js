// inspector.esx.js
// The inspector window of `xscript //debugger FILE`, drawn in the console as
// Chrome's Sources panel is: the source on the left (breakpoints, the line the
// program stopped at), Watch, Call Stack and Scope on the right, and a Console
// below that evaluates in the selected frame. It talks to the program side
// (program.esx.js) through a send function, takes the program's messages with
// message(), and keys with key(); screen() gives the window's lines.
//
// The keys are DevTools' own (its default shortcuts), as the key helper names
// them; ACTIONS has them, and HELP says what each does. A typed character comes
// as `text:` and the character.

import { paint, strip, visibleLength } from '../console/ansi.esx.js';
import { highlight } from '../highlight/highlight.esx.js';

// The panes, in Tab's order.
const PANES = ['sources', 'watch', 'stack', 'scope', 'console'];

// What each key does, by DevTools' default shortcuts: F9 is its "Step", which
// here is step into; Ctrl+E (stop at exceptions) and Ctrl+Q (close) are this
// window's own. Keys not here go to the pane with focus.
const ACTIONS = {
    'F8': 'go', 'Ctrl+\\': 'go'
    , 'F10': 'over', "Ctrl+'": 'over'
    , 'F11': 'into', 'Ctrl+;': 'into', 'F9': 'into'
    , 'Shift+F11': 'out', 'Ctrl+Shift+;': 'out'
    , 'Ctrl+G': 'line'
    , 'Ctrl+B': 'breakpoint', 'Ctrl+Alt+B': 'condition', 'Ctrl+Shift+B': 'enable', 'Ctrl+F8': 'activate'
    , 'Ctrl+E': 'exceptions'
    , 'Ctrl+.': 'nextFrame', 'Ctrl+,': 'previousFrame'
    , 'Escape': 'console', 'Ctrl+`': 'console', 'Ctrl+L': 'clear'
    , 'Tab': 'nextPane', 'Shift+Tab': 'previousPane'
    , 'F1': 'help', 'Ctrl+Q': 'close'
};

// The help (F1): headings, and keys with what they do, the words to notice
// between asterisks.
const HELP = [
    'Stepping'
    , [['F8', 'Ctrl+\\'], '*resume*, or *pause* while the program runs']
    , [['F10', "Ctrl+'"], 'step *over*: the next statement here, past any call']
    , [['F11', 'Ctrl+;', 'F9'], 'step *into*: the next statement, inside a call too']
    , [['Shift+F11', 'Ctrl+Shift+;'], 'step *out*: on in the caller, once this function returns']
    , 'Sources and breakpoints'
    , [['Ctrl+G'], '*go to* a line in Sources, by its number']
    , [['Ctrl+B'], '*set* or *clear* a breakpoint on the line marked in Sources']
    , [['Ctrl+Alt+B'], 'a breakpoint with a *condition*, typed in the Console']
    , [['Ctrl+Shift+B'], '*enable* or *disable* the breakpoint on the line']
    , [['Ctrl+F8'], '*deactivate* every breakpoint, or activate them again']
    , [['Ctrl+E'], '*stop at exceptions*: uncaught ones, all, or none, in turn']
    , 'Call Stack and Console'
    , [['Ctrl+.', 'Ctrl+,'], 'the *next* call frame (its caller), or the *previous* one']
    , [['Escape', 'Ctrl+`'], 'to the *Console* and back']
    , [['Enter'], 'in the Console: *evaluate* the line in the selected frame']
    , [['Up', 'Down'], 'in the Console: *recall* what you typed before']
    , [['Ctrl+L'], '*clear* the Console']
    , 'Panes and the window'
    , [['Tab', 'Shift+Tab'], 'the *next* pane, or the one before']
    , [['Up Down PageUp PageDown Home End'], '*move* in the pane']
    , [['Left', 'Right'], 'Sources: the *other scripts*; Scope: *fold* and *unfold*']
    , [['Enter'], 'Scope: *unfold*, or call a getter; Watch: *add* or *edit*']
    , [['Delete'], 'Watch: *remove* the expression']
    , [['F1', '?'], 'this *help*: Up and Down scroll it, any other key closes it']
    , [['Ctrl+Q'], '*close* the debugger; the program continues without it']
];

// The keys the top line names.
const HINT = [['F8', 'go/pause'], ['F10', 'over'], ['F11', 'into'], ['Shift+F11', 'out'], ['Ctrl+B', 'breakpoint'], ['F1', 'help']];

// The keys Windows Terminal keeps for itself by default (full screen, its
// settings): in a window a terminal hosts (keys.ps1 says so) the top line names
// F9 for step into, and the help shows these dimmed, with a note.
const TERMINAL_KEYS = new Set(['F11', 'Ctrl+,']);

// The pane borders: light, and heavy for the pane with focus, which is drawn in
// the colors of the rainbow too.
const LIGHT = ['┌', '─', '┐', '│', '└', '┘'];
const HEAVY = ['┏', '━', '┓', '┃', '┗', '┛'];
const RAINBOW = ['91', '93', '92', '96', '94', '95'];

// What a stop's reason reads as, after "Paused".
const REASONS = {
    entry: 'before the first statement'
    , breakpoint: 'on a breakpoint'
    , debugger: 'on a debugger statement'
    , step: 'after a step'
    , exception: 'on an exception'
    , pause: 'by request'
};

// The colors, as SGR parameters: 16 of them, as every console shows.
const STYLE = {
    border: '2'
    , title: '1'
    , focused: '1;97'
    , status: '1;97'
    , hint: '2'
    , key: '1;93'
    , keyword: '1;96'
    , heading: '1;4'
    , off: '90'
    , gutter: '90'
    , breakpoint: '91'
    , current: '93'
    , here: '44'
    , cursor: '7'
    , selected: '7'
    , name: '96'
    , number: '33'
    , string: '32'
    , empty: '90'
    , function: '95'
    , error: '91'
    , input: '97'
};

/*
 * clip
 * Styled text cut to `width` visible characters, its escape sequences kept and
 * any style still open reset, then padded with spaces to exactly `width`.
 */
function clip(text /*:string*/, width /*:number*/) /*:string*/ {
    if(width <= 0)
        return '';

    // Text with no escape sequences is cut and padded as it is.
    if(text.indexOf('\x1B') < 0)
        return text.length >= width ? text.slice(0, width) : text + ' '.repeat(width - text.length);

    const visible = visibleLength(text);

    if(visible <= width)
        return text + ' '.repeat(width - visible);

    let out = ''
        , shown = 0
        , index = 0;

    cutting: while(index < text.length && shown < width) {
        const sequence = text.charAt(index) === '\x1B' ? /^\x1B(?:\[[0-?]*[ -\/]*[@-~]|\][^\x07\x1B]*(?:\x07|\x1B\\)?|[ -\/]*[0-~])/.exec(text.slice(index)) : null;

        if(sequence !== null) {
            out += sequence[0];
            index += sequence[0].length;

            continue cutting;
        }

        out += text.charAt(index);
        ++index;
        ++shown;
    } // :cutting

    return out + '\x1B[0m';
}

/*
 * opensFirst
 * Whether a scope shows unfolded when a frame is first shown: the innermost
 * one, and the scopes of the function itself, as Chrome shows them.
 */
function opensFirst(scope /*:object*/, position /*:number*/) /*:boolean*/ {
    return position === 0 || ['block', 'catch', 'with', 'local'].includes(scope.kind);
}

/*
 * shortPath
 * A path's file name, for titles and the call stack.
 */
function shortPath(path /*:string*/) /*:string*/ {
    return String(path || '(eval)').replace(/^.*[\\\/]/, '') || '(eval)';
}

/*
 * keyOf
 * A breakpoint's key: its path without case, and its line.
 */
function keyOf(path /*:string*/, line /*:number*/) /*:string*/ {
    return String(path).toLowerCase() + '|' + line;
}

/*
 * wire
 * A breakpoint as the program side takes it: its path, line and any condition.
 */
function wire(point /*:object*/) /*:object*/ {
    return point.condition ? { path: point.path, line: point.line, condition: point.condition } : { path: point.path, line: point.line };
}

/**
 * The inspector: what one session shows, and what its keys do.
 */
export class Inspector {
    #send;
    #colors;
    #ids = 0;
    #pending = new Map();
    #scripts = new Map();

    /*
     * constructor
     * Makes the inspector's state: how it sends messages, its size and colors, and
     * empty panes, waiting for the program side.
     */
    constructor(options /*:object*/) {
        this.#send   = options.send;
        this.#colors = options.colors !== false;
        this.width   = options.width || 120;
        this.height  = options.height || 30;
        this.terminal = options.terminal === true;
        this.state   = 'waiting';
        this.main    = null;
        this.paused  = null;
        this.frame   = 0;
        this.scopes  = new Map();
        this.open    = new Set();
        this.members = new Map();
        this.breakpoints = new Map();
        this.active  = true;
        this.exceptions = 'none';
        this.watches = [];
        this.log     = [];
        this.history = [];
        this.recall  = -1;
        this.input   = { text: '', at: 0, mode: 'console', line: 0 };
        this.focus   = 'sources';
        this.view    = { path: null, line: 1, top: 1 };
        this.rows    = { watch: 0, scope: 0 };
        this.help    = false;
        this.helpTop = 0;
        this.done    = false;
        this.outcome = null;
        this.quiet   = false;
    }

    // ---- The program's messages ----

    /*
     * message
     * One message from the program side.
     */
    message(message /*:object*/) /*:void*/ {
        switch(message.type) {
            case 'hello': {
                this.main = message.path;
                this.#scripts.set(message.path.toLowerCase(), { path: message.path, source: message.source, lines: null });
                this.show(message.path, 1);
                this.state = 'starting';
                this.#send({ type: 'start', breakpoints: [...this.breakpoints.values()].filter((point) => this.isOn(point)).map(wire), exceptions: this.exceptions });
            } break;

            case 'paused': {
                this.state   = 'paused';
                this.paused  = message;
                this.frame   = 0;
                this.rows.scope = 0;
                this.scopes  = new Map([[0, message.scopes]]);
                this.members = new Map();
                this.open    = new Set(message.scopes.map((scope, index) => opensFirst(scope, index) ? '0:' + index : null).filter((key) => key !== null));

                if(message.reason === 'exception' && message.exception)
                    this.say('error', (message.uncaught ? 'Uncaught exception: ' : 'Exception: ') + message.exception.description);

                this.showFrame(0);
                this.evaluateWatches();
            } break;

            case 'resumed': {
                this.state  = 'running';
                this.paused = null;
                this.members = new Map();
            } break;

            case 'reply': {
                const then = this.#pending.get(message.id);

                this.#pending.delete(message.id);

                if(then !== void null)
                    then(message.error ? null : message.result, message.error || null);
            } break;

            case 'ended': {
                this.state   = 'ended';
                this.paused  = null;
                this.outcome = message;

                if(message.error)
                    this.say('error', 'The program ended with ' + message.error.name + ': ' + message.error.message);
                else
                    this.say('info', 'The program ended' + (message.value && message.value.type !== 'undefined' ? ': ' + message.value.description : '.'));

                if(message.failure)
                    this.say('error', 'The debugger failed: ' + message.failure.message);
            } break;
        } // :switch message.type
    }

    /*
     * request
     * Asks the program side something; `then` gets the result, or null and the error.
     */
    request(method /*:string*/, params /*:object*/, then /*:function*/) /*:void*/ {
        const id = ++this.#ids;

        this.#pending.set(id, then);
        this.#send({ type: 'request', id, method, params });
    }

    /*
     * say
     * Adds a line to the Console's log.
     */
    say(kind /*:string*/, text /*:string*/) /*:void*/ {
        lines: for(const line of String(text).split('\n'))
            this.log.push({ kind, text: line });

        if(this.log.length > 500)
            this.log.splice(0, this.log.length - 500);
    }

    // ---- What the panes look at ----

    /*
     * script
     * A loaded script by path, asking the program for its source the first time.
     */
    script(path /*:string*/) /*:?object*/ {
        const key = String(path).toLowerCase();

        if(this.#scripts.has(key))
            return this.#scripts.get(key);

        if(path) {
            this.#scripts.set(key, { path, source: null, lines: null });
            this.request('source', { path }, (source) => {
                this.#scripts.get(key).source = source === null ? '(no source)' : source;
            });
        }

        return this.#scripts.get(key) || null;
    }

    /*
     * show / showFrame
     * Puts a file and line in the Sources pane; a frame's place.
     */
    show(path /*:string*/, line /*:number*/) /*:void*/ {
        this.view.path = path;
        this.view.line = Math.max(1, line);
        this.script(path);
    }

    showFrame(index /*:number*/) /*:void*/ {
        const frame = this.paused !== null ? this.paused.frames[index] : null;

        if(frame != null)
            this.show(frame.path || this.main, frame.line);
    }

    /*
     * evaluateWatches
     * Each watch expression, in the selected frame.
     */
    evaluateWatches() /*:void*/ {
        watches: for(const watch of this.watches)
            this.evaluateWatch(watch);
    }

    /*
     * evaluateWatch
     * Evaluates a watch expression in the selected frame while the program is
     * paused; its value, or an error, comes back later. While the program runs, a
     * watch has no value.
     */
    evaluateWatch(watch /*:object*/) /*:void*/ {
        if(this.state !== 'paused') {
            watch.value = null;

            return;
        }

        this.request('evaluate', { frame: this.frame, code: watch.code }, (result, error) => {
            watch.value = error !== null
                ? { type: 'error', description: error.message }
                : result.thrown ? { type: 'error', description: result.error.name + ': ' + result.error.message } : result.value;
        });
    }

    /*
     * selectFrame
     * Makes a frame the one the Scope, Watch and Console panes look at.
     */
    selectFrame(index /*:number*/) /*:void*/ {
        if(false
            || this.paused === null
            || index < 0
            || index >= this.paused.frames.length
        )
            return;

        this.frame = index;
        this.rows.scope = 0;
        this.showFrame(index);

        if(!this.scopes.has(index)) {
            this.request('scopes', { frame: index }, (scopes) => {
                if(scopes !== null && this.paused !== null) {
                    this.scopes.set(index, scopes);
                    scopes.forEach((scope, position) => {
                        if(opensFirst(scope, position))
                            this.open.add(index + ':' + position);
                    });
                }
            })
        }

        this.evaluateWatches();
    }

    // ---- Keys ----

    /*
     * key
     * One key, as the key helper names it.
     */
    key(name /*:string*/) /*:void*/ {
        if(this.help) {
            const rows = this.layout().height - 3
                , last = Math.max(0, this.helpLines().length - rows)
                , top = Math.min(this.helpTop, last);

            switch(name) {
                case 'Up': {
                    this.helpTop = Math.max(0, top - 1)
                } return;
                case 'Down': {
                    this.helpTop = Math.min(last, top + 1)
                } return;
                case 'PageUp': {
                    this.helpTop = Math.max(0, top - rows)
                } return;
                case 'PageDown': {
                    this.helpTop = Math.min(last, top + rows)
                } return;
                case 'Home': {
                    this.helpTop = 0
                } return;
                case 'End': {
                    this.helpTop = last
                } return;
            } // :switch name

            this.help = false;
            this.helpTop = 0;

            return;
        }

        const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;

        switch(action) {
            case 'go': {
                if(this.state === 'paused')
                    this.#send({ type: 'continue' });
                else if(this.state === 'running')
                    this.#send({ type: 'pause' });
            } return;

            case 'over':
            case 'into':
            case 'out': {
                if(this.state === 'paused')
                    this.#send({ type: action });
            } return;

            case 'line': {
                if(this.view.path === null)
                    return;

                this.focus = 'console';
                this.input = { text: '', at: 0, mode: 'line', line: 0 };
            } return;

            case 'breakpoint': {
                this.toggleBreakpoint(this.view.path, this.view.line, null)
            } return;

            case 'condition': {
                this.focus = 'console';
                this.input = { text: '', at: 0, mode: 'condition', line: this.view.line, path: this.view.path };
            } return;

            case 'enable': {
                this.enableBreakpoint(this.view.path, this.view.line)
            } return;

            case 'activate': {
                this.activateBreakpoints(!this.active)
            } return;

            // In turn, from none: uncaught ones (DevTools' "Pause on uncaught
            // exceptions"), then every one ("and caught ones" too).
            case 'exceptions': {
                this.exceptions = { none: 'uncaught', uncaught: 'all', all: 'none' }[this.exceptions];
                this.say('info', { uncaught: 'The program stops at exceptions nothing catches.', all: 'The program stops at every exception, caught or not.', none: 'The program no longer stops at exceptions.' }[this.exceptions]);

                if(this.live())
                    this.#send({ type: 'exceptions', mode: this.exceptions });
            } return;

            case 'nextFrame':
            case 'previousFrame': {
                this.selectFrame(this.frame + (action === 'nextFrame' ? 1 : -1))
            } return;

            case 'clear': {
                this.log = []
            } return;

            case 'close': {
                if(this.live())
                    this.#send({ type: 'detach' });

                this.done = true;
            } return;

            case 'help': {
                this.help = true
            } return;

            case 'nextPane':
            case 'previousPane': {
                this.focus = PANES[(PANES.indexOf(this.focus) + (action === 'nextPane' ? 1 : PANES.length - 1)) % PANES.length]
            } return;

            case 'console': {
                if(this.input.mode !== 'console') {
                    const from = this.input.from;

                    this.input = { text: '', at: 0, mode: 'console', line: 0 };
                    this.focus = from || 'sources';
                } else {
                    this.focus = this.focus === 'console' ? 'sources' : 'console'
                }
            } return;
        } // :switch action

        switch(this.focus) {
            case 'sources': {
                this.sourcesKey(name)
            } break;
            case 'watch': {
                this.watchKey(name)
            } break;
            case 'stack': {
                this.stackKey(name)
            } break;
            case 'scope': {
                this.scopeKey(name)
            } break;
            case 'console': {
                this.consoleKey(name)
            } break;
        } // :switch this.focus
    }

    /*
     * live
     * Whether the program side is there to tell: started, and not over.
     */
    live() /*:boolean*/ {
        return this.state !== 'waiting' && this.state !== 'ended';
    }

    /*
     * isOn
     * Whether a breakpoint stops the program: enabled, while breakpoints are
     * active. The program side has only these.
     */
    isOn(point /*:object*/) /*:boolean*/ {
        return this.active && point.enabled;
    }

    /*
     * tell
     * Gives the program side a breakpoint, or takes it back.
     */
    tell(point /*:object*/, on /*:boolean*/) /*:void*/ {
        if(this.live())
            this.#send(on ? { type: 'setBreakpoint', ...wire(point) } : { type: 'clearBreakpoint', path: point.path, line: point.line });
    }

    /*
     * toggleBreakpoint
     * Sets a breakpoint on a line, or clears the one there.
     */
    toggleBreakpoint(path /*:string*/, line /*:number*/, condition /*:?string*/) /*:void*/ {
        if(!path)
            return;

        const key = keyOf(path, line);
        const old = this.breakpoints.get(key);

        if(old !== void null && condition === null) {
            this.breakpoints.delete(key);

            if(this.isOn(old))
                this.tell(old, false);

            return;
        }

        const point = condition ? { path, line, condition, enabled: true } : { path, line, enabled: true };

        this.breakpoints.set(key, point);

        if(this.isOn(point))
            this.tell(point, true);
    }

    /*
     * enableBreakpoint
     * Turns the breakpoint on a line off, keeping it, or on again.
     */
    enableBreakpoint(path /*:string*/, line /*:number*/) /*:void*/ {
        const point = path ? this.breakpoints.get(keyOf(path, line)) : void null;

        if(point === void null) {
            this.say('info', 'No breakpoint on line ' + line + ' to enable or disable (Ctrl+B sets one).');

            return;
        }

        point.enabled = !point.enabled;

        if(this.active)
            this.tell(point, point.enabled);
    }

    /*
     * activateBreakpoints
     * Turns every breakpoint off at once, keeping them, or on again.
     */
    activateBreakpoints(active /*:boolean*/) /*:void*/ {
        this.active = active;
        this.say('info', active ? 'Breakpoints are active again.' : 'Breakpoints are deactivated (Ctrl+F8 activates them).');

        points: for(const point of this.breakpoints.values())
            if(point.enabled)
                this.tell(point, active);
    }

    /*
     * lineCount
     * How many lines the script in Sources has (1 while its source is on its way).
     */
    lineCount() /*:number*/ {
        const script = this.script(this.view.path);

        return script !== null && script.source !== null ? script.source.split('\n').length : 1;
    }

    /*
     * sourcesKey
     * Handles a key in the Sources pane: moving through the file, and setting
     * breakpoints.
     */
    sourcesKey(name /*:string*/) /*:void*/ {
        const count = this.lineCount();
        const page = Math.max(1, this.layout().top - 3);

        switch(name) {
            case 'Up': {
                this.view.line = Math.max(1, this.view.line - 1)
            } break;
            case 'Down': {
                this.view.line = Math.min(count, this.view.line + 1)
            } break;
            case 'PageUp': {
                this.view.line = Math.max(1, this.view.line - page)
            } break;
            case 'PageDown': {
                this.view.line = Math.min(count, this.view.line + page)
            } break;
            case 'Home': {
                this.view.line = 1
            } break;
            case 'End': {
                this.view.line = count
            } break;

            case 'Left':
            case 'Right': {
                const paths = this.paused !== null ? this.paused.scripts : [...this.#scripts.values()].map((entry) => entry.path);
                const at = paths.findIndex((path) => path.toLowerCase() === String(this.view.path).toLowerCase());

                if(paths.length > 1)
                    this.show(paths[(at + (name === 'Right' ? 1 : paths.length - 1)) % paths.length], 1);
            } break;

            default: {
                if(name === 'text:?')
                    this.help = true;
            } break;
        } // :switch name
    }

    /*
     * watchKey
     * Handles a key in the Watch pane: moving between watches, and adding, editing
     * and removing them.
     */
    watchKey(name /*:string*/) /*:void*/ {
        switch(name) {
            case 'Up': {
                this.rows.watch = Math.max(0, this.rows.watch - 1)
            } break;
            case 'Down': {
                this.rows.watch = Math.min(this.watches.length, this.rows.watch + 1)
            } break;

            case 'Enter': {
                const watch = this.watches[this.rows.watch];

                this.input = { text: watch ? watch.code : '', at: watch ? watch.code.length : 0, mode: 'watch', index: this.rows.watch, from: 'watch' };
                this.focus = 'console';
            } break;

            case 'Delete':
            case 'Backspace': {
                if(this.rows.watch < this.watches.length)
                    this.watches.splice(this.rows.watch, 1);
            } break;

            default: {
                if(name === 'text:?')
                    this.help = true;
            } break;
        } // :switch name
    }

    /*
     * stackKey
     * Handles a key in the Call Stack pane: selecting a frame.
     */
    stackKey(name /*:string*/) /*:void*/ {
        switch(name) {
            case 'Up': {
                this.selectFrame(this.frame - 1)
            } break;
            case 'Down': {
                this.selectFrame(this.frame + 1)
            } break;
            case 'Home': {
                this.selectFrame(0)
            } break;
            case 'End': {
                this.selectFrame(this.paused !== null ? this.paused.frames.length - 1 : 0)
            } break;

            default: {
                if(name === 'text:?')
                    this.help = true;
            } break;
        } // :switch name
    }

    /*
     * scopeKey
     * Handles a key in the Scope pane: moving between rows, and unfolding or
     * folding an object.
     */
    scopeKey(name /*:string*/) /*:void*/ {
        const rows = this.scopeRows();
        const row = rows[this.rows.scope];

        switch(name) {
            case 'Up': {
                this.rows.scope = Math.max(0, this.rows.scope - 1)
            } break;
            case 'Down': {
                this.rows.scope = Math.min(Math.max(0, rows.length - 1), this.rows.scope + 1)
            } break;
            case 'Home': {
                this.rows.scope = 0
            } break;
            case 'End': {
                this.rows.scope = Math.max(0, rows.length - 1)
            } break;

            case 'Right':
            case 'Enter': {
                if(row === void null)
                    break;

                if(row.getter) {
                    this.request('getter', { handle: row.owner, name: row.name }, (value, error) => {
                        row.member.value = error !== null ? { type: 'error', description: error.message } : value;
                        row.member.getter = false;
                    })
                } else if(row.key !== null && !this.open.has(row.key)) {
                    this.open.add(row.key);

                    if(row.handle != null && !this.members.has(row.handle))
                        this.request('properties', { handle: row.handle }, (members) => {
                            this.members.set(row.handle, members === null ? [] : members);
                        });
                } else if(name === 'Right' && row.key !== null) {
                    this.rows.scope = Math.min(rows.length - 1, this.rows.scope + 1)
                }
            } break;

            case 'Left': {
                if(row === void null)
                    break;

                if(row.key !== null && this.open.has(row.key))
                    this.open.delete(row.key);
                else if(row.parent != null)
                    this.rows.scope = rows.indexOf(row.parent);
            } break;

            default: {
                if(name === 'text:?')
                    this.help = true;
            } break;
        } // :switch name
    }

    /*
     * consoleKey
     * Handles a key in the Console pane: editing the line, walking its history, and
     * running it.
     */
    consoleKey(name /*:string*/) /*:void*/ {
        const input = this.input;

        if(name.startsWith('text:')) {
            const text = name.slice(5);

            input.text = input.text.slice(0, input.at) + text + input.text.slice(input.at);
            input.at += text.length;

            return;
        }

        switch(name) {
            case 'Backspace': {
                if(input.at > 0) {
                    input.text = input.text.slice(0, input.at - 1) + input.text.slice(input.at);
                    --input.at;
                }
            } break;

            case 'Delete': {
                input.text = input.text.slice(0, input.at) + input.text.slice(input.at + 1)
            } break;
            case 'Left': {
                input.at = Math.max(0, input.at - 1)
            } break;
            case 'Right': {
                input.at = Math.min(input.text.length, input.at + 1)
            } break;
            case 'Home': {
                input.at = 0
            } break;
            case 'End': {
                input.at = input.text.length
            } break;

            case 'Up':
            case 'Down': {
                if(input.mode !== 'console' || this.history.length === 0)
                    break;

                this.recall = name === 'Up'
                    ? (this.recall < 0 ? this.history.length - 1 : Math.max(0, this.recall - 1))
                    : (this.recall < 0 ? -1 : this.recall + 1 >= this.history.length ? -1 : this.recall + 1);
                input.text = this.recall < 0 ? '' : this.history[this.recall];
                input.at = input.text.length;
            } break;

            case 'Enter': {
                this.submit()
            } break;
        } // :switch name
    }

    /*
     * submit
     * The input line: code to evaluate, a watch expression, or a breakpoint's condition.
     */
    submit() /*:void*/ {
        const input = this.input;
        const text = input.text.trim();

        this.input = { text: '', at: 0, mode: 'console', line: 0 };
        this.recall = -1;

        if(input.mode === 'watch') {
            this.focus = 'watch';

            if(text === '')
                return;

            const watch = { code: text, value: null };

            if(input.index < this.watches.length)
                this.watches[input.index] = watch;
            else
                this.watches.push(watch);

            this.evaluateWatch(watch);

            return;
        }

        if(input.mode === 'condition') {
            this.focus = 'sources';

            if(text !== '')
                this.toggleBreakpoint(input.path, input.line, text);

            return;
        }

        // A line number, as DevTools' Go to line takes it: 12, :12 or 12:5 (the
        // column is left aside), kept within the script.
        if(input.mode === 'line') {
            const number = /^:?(\d+)(?::\d+)?$/.exec(text);

            this.focus = 'sources';

            if(text === '')
                return;

            if(number === null)
                this.say('error', 'Not a line number: ' + text);
            else
                this.view.line = Math.max(1, Math.min(this.lineCount(), Number(number[1])));

            return;
        }

        if(text === '')
            return;

        this.history.push(text);
        this.say('input', '> ' + text);

        if(this.state !== 'paused') {
            this.say('error', 'The program is ' + (this.state === 'ended' ? 'over' : 'running') + '; code runs while it is stopped (F8 pauses it).');

            return;
        }

        this.request('evaluate', { frame: this.frame, code: text }, (result, error) => {
            if(error !== null) {
                this.say('error', error.message);

                return;
            }

            if(result.thrown)
                this.say('error', 'Uncaught ' + result.value.description);
            else
                this.say(result.value.type, result.value.description);

            this.refresh();
        });
    }

    /*
     * refresh
     * After code in the Console ran, which may have changed what the panes show:
     * the scopes already loaded, the objects unfolded and the watch expressions,
     * asked for again. An object keeps its handle while the program is stopped,
     * so what was unfolded stays so.
     */
    refresh() /*:void*/ {
        if(this.state !== 'paused')
            return;

        indexes: for(const index of [...this.scopes.keys()])
            this.request('scopes', { frame: index }, (scopes) => {
                if(scopes !== null && this.paused !== null)
                    this.scopes.set(index, scopes);
            });

        handles: for(const handle of [...this.members.keys()])
            this.request('properties', { handle }, (members) => {
                if(members !== null && this.paused !== null)
                    this.members.set(handle, members);
            });

        this.evaluateWatches();
    }

    // ---- The Scope pane's tree ----

    /*
     * scopeRows
     * The rows of the Scope pane: each scope, and under an open one its variables,
     * and under an open object its members, as far as they have come.
     */
    scopeRows() /*:Array*/ {
        const rows = [];
        const scopes = this.scopes.get(this.frame) || [];

        /*
         * value
         * Adds a row for a value and, when the value is unfolded and its members
         * are known, a row for each member below it.
         */
        const value = (label, remote, depth, parent, member) => {
            const key = remote != null && remote.handle != null && (remote.type === 'object' || remote.type === 'function') ? 'h' + remote.handle : null;
            const row = { label, remote, depth, parent, key, handle: remote != null ? remote.handle : null, member, getter: false };

            rows.push(row);

            if(true
                && key !== null
                && this.open.has(key)
                && this.members.has(remote.handle)
            ) {
                entries: for(const entry of this.members.get(remote.handle)) {
                    if(entry.getter) {
                        rows.push({ label: entry.name, remote: { type: 'getter', description: '(...)' }, depth: depth + 1, parent: row, key: null, handle: null, getter: true, owner: remote.handle, name: entry.name, member: entry })
                    } else if(entry.more !== void null) {
                        rows.push({ label: '…', remote: { type: 'empty', description: entry.more + ' more' }, depth: depth + 1, parent: row, key: null, handle: null })
                    } else {
                        value(entry.name, entry.value, depth + 1, row, entry)
                    }
                }
            }
        };

        scopes.forEach((scope, position) => {
            const key = this.frame + ':' + position;
            const title = { block: 'Block', catch: 'Catch', with: 'With', local: 'Local', closure: 'Closure', module: 'Module', script: 'Script', global: 'Global' }[scope.kind] || scope.kind;
            const row = { label: title + (scope.name && scope.kind === 'closure' ? ' (' + scope.name + ')' : ''), remote: null, depth: 0, parent: null, key, handle: null, group: true };

            rows.push(row);

            if(!this.open.has(key))
                return;

            if(scope.object !== void null) {
                if(scope.object.handle != null && !this.members.has(scope.object.handle)) {
                    this.members.set(scope.object.handle, []);
                    this.request('properties', { handle: scope.object.handle }, (members) => {
                        this.members.set(scope.object.handle, members === null ? [] : members);
                    });
                }

                entries: for(const entry of this.members.get(scope.object.handle) || [])
                    if(true
                        && !entry.getter
                        && entry.more === void null
                        && entry.name !== '[[Prototype]]'
                    )
                        value(entry.name, entry.value, 1, row, entry);

                return;
            }

            variables: for(const variable of scope.variables)
                value(variable.name, variable.value, 1, row, variable);
        });

        return rows;
    }

    // ---- The screen ----

    /*
     * paint
     * Styled text, when the window shows colors.
     */
    paint(text /*:string*/, style /*:string*/) /*:string*/ {
        return this.#colors && style ? paint(text, style) : text;
    }

    /*
     * valueText
     * A value's description in its type's color.
     */
    valueText(remote /*:?object*/) /*:string*/ {
        if(remote == null)
            return this.paint('…', STYLE.empty);

        const style = { number: STYLE.number, bigint: STYLE.number, boolean: STYLE.number, string: STYLE.string, undefined: STYLE.empty, null: STYLE.empty, empty: STYLE.empty, function: STYLE.function, error: STYLE.error, getter: STYLE.empty }[remote.type] || '';

        return this.paint(String(remote.description).split('\n')[0], style);
    }

    /*
     * layout
     * Where the panes go: the Sources pane's width and the height above the Console.
     */
    layout() /*:object*/ {
        const width  = Math.max(60, this.width)
            , height = Math.max(16, this.height)
            , lower  = Math.max(6, Math.floor(height / 4))
            , top    = height - 1 - lower
            , left   = Math.floor(width * 0.6);

        return { width, height, lower, top, left, right: width - left };
    }

    /*
     * box
     * A pane: a border with its title, and its lines clipped to fit inside. The
     * pane with focus has a heavy border, in the colors of the rainbow.
     */
    box(pane /*:?string*/, title /*:string*/, width /*:number*/, height /*:number*/, lines /*:Array*/) /*:Array*/ {
        const focused = pane !== null && this.focus === pane
            , [corner, across, right, down, foot, end] = focused ? HEAVY : LIGHT
            , inner   = width - 2
            , label   = ' ' + title + ' '
            , shown   = visibleLength(label)
            , edge    = (text, row, column) => this.edge(text, row, column, focused)
            , head    = edge(corner, 0, 0) + this.paint(label, focused ? STYLE.focused : STYLE.title) + edge(across.repeat(Math.max(0, inner - shown)) + right, 0, 1 + shown)
            , out     = [shown > inner ? clip(head, width) : head];

        lines: for(let index = 0; index < height - 2; ++index)
            out.push(edge(down, index + 1, 0) + clip(lines[index] !== void null ? lines[index] : '', inner) + edge(down, index + 1, width - 1));

        out.push(edge(foot + across.repeat(inner) + end, height - 1, 0));

        return out;
    }

    /*
     * edge
     * A run of a pane's border, starting at a row and column of the pane: dim,
     * or for the pane with focus a color a character, the rainbow's colors in
     * stripes along the diagonals.
     */
    edge(text /*:string*/, row /*:number*/, column /*:number*/, focused /*:boolean*/) /*:string*/ {
        if(!focused || !this.#colors)
            return this.paint(text, STYLE.border);

        let out = '';

        characters: for(let index = 0; index < text.length; ++index)
            out += '\x1B[' + RAINBOW[(row + column + index) % RAINBOW.length] + 'm' + text.charAt(index);

        return out + '\x1B[0m';
    }

    /*
     * sourcesLines
     * The Sources pane: line numbers, breakpoints, the stopped line, the cursor.
     */
    sourcesLines(height /*:number*/) /*:Array*/ {
        const script = this.view.path !== null ? this.script(this.view.path) : null;

        if(script === null)
            return [this.paint(this.state === 'waiting' ? 'Waiting for the program to start…' : 'No source.', STYLE.empty)];

        if(script.source === null)
            return [this.paint('Loading ' + shortPath(script.path) + '…', STYLE.empty)];

        if(script.lines === null)
            script.lines = highlight(script.source, { colors: this.#colors });

        const lines = script.lines
            , count = lines.length
            , digits = String(count).length
            , rows = height - 2
            , here = this.paused !== null && this.paused.frames[this.frame] != null && String(this.paused.frames[this.frame].path || this.main).toLowerCase() === String(script.path).toLowerCase() ? this.paused.frames[this.frame].line : null;

        // Keep the cursor in view, a few lines from the edges.
        if(this.view.line < this.view.top + 2)
            this.view.top = Math.max(1, this.view.line - 2);

        if(this.view.line > this.view.top + rows - 3)
            this.view.top = Math.max(1, Math.min(count - rows + 1, this.view.line - rows + 3));

        const out = [];

        numbers: for(let number = this.view.top; number < this.view.top + rows && number <= count; ++number) {
            const point = this.breakpoints.get(keyOf(script.path, number));
            const mark = point === void null ? ' ' : this.isOn(point) ? this.paint(point.condition ? '◆' : '●', STYLE.breakpoint) : this.paint(point.condition ? '◇' : '○', STYLE.off);
            const arrow = number === here ? this.paint('▶', STYLE.current) : ' ';
            const label = (number === this.view.line && this.focus === 'sources') ? this.paint(String(number).padStart(digits), STYLE.cursor) : this.paint(String(number).padStart(digits), STYLE.gutter);
            const code = number === here ? this.paint(strip(lines[number - 1]), STYLE.here) : lines[number - 1];

            out.push(mark + label + arrow + ' ' + code);
        }

        return out;
    }

    /*
     * watchLines / stackLines / scopeLines / consoleLines
     * The other panes' lines, the selected row marked when the pane has focus.
     */
    watchLines() /*:Array*/ {
        const out = this.watches.map((watch, index) => this.mark('watch', index, this.paint(watch.code, STYLE.name) + ': ' + (this.state === 'paused' ? this.valueText(watch.value) : this.paint('(not stopped)', STYLE.empty))));

        out.push(this.mark('watch', this.watches.length, this.paint('+ Enter adds an expression', STYLE.empty)));

        return out;
    }

    stackLines() /*:Array*/ {
        if(this.paused === null)
            return [this.paint(this.state === 'running' ? 'Running (F8 pauses).' : this.state === 'ended' ? 'The program is over.' : 'Not stopped.', STYLE.empty)];

        return this.paused.frames.map((frame, index) => {
            const text = (index === this.frame ? this.paint('▶', STYLE.current) : ' ') + ' ' + frame.name + '  ' + this.paint(shortPath(frame.path) + ':' + frame.line, STYLE.empty);

            return this.focus === 'stack' && index === this.frame ? this.paint(strip(text), STYLE.selected) : text;
        });
    }

    /*
     * scopeLines
     * The Scope pane's lines: each row indented by its depth, with its fold mark,
     * its name and its value.
     */
    scopeLines() /*:Array*/ {
        if(this.paused === null)
            return [];

        return this.scopeRows().map((row, index) => {
            const indent = '  '.repeat(row.depth);
            const fold = row.key !== null ? (this.open.has(row.key) ? '▼ ' : '▶ ') : '  ';
            const text = row.group
                ? indent + fold + this.paint(row.label, STYLE.title)
                : indent + fold + this.paint(row.label, STYLE.name) + ': ' + this.valueText(row.remote);

            return this.mark('scope', index, text);
        });
    }

    /*
     * consoleLines
     * The Console pane's lines: the last entries that fit, then the input line with
     * its prompt and cursor.
     */
    consoleLines(height /*:number*/) /*:Array*/ {
        const rows = height - 2
            , input = this.input
            , prompt = input.mode === 'watch' ? 'Watch: ' : input.mode === 'condition' ? 'Condition for line ' + input.line + ': ' : input.mode === 'line' ? 'Go to line (1-' + this.lineCount() + '): ' : '> '
            , cursor = this.focus === 'console' ? this.paint(input.text.charAt(input.at) || ' ', STYLE.cursor) : (input.text.charAt(input.at) || '')
            , line = this.paint(prompt, STYLE.input) + input.text.slice(0, input.at) + cursor + input.text.slice(input.at + 1)
            , styles = { input: STYLE.input, error: STYLE.error, info: STYLE.empty, number: STYLE.number, bigint: STYLE.number, boolean: STYLE.number, string: STYLE.string, undefined: STYLE.empty, null: STYLE.empty, function: STYLE.function }
            , shown = this.log.slice(Math.max(0, this.log.length - (rows - 1)));

        return shown.map((entry) => this.paint(entry.text, styles[entry.kind] || '')).concat([line]);
    }

    /*
     * mark
     * A row of a list pane, shown selected when it is that pane's row and the pane has focus.
     */
    mark(pane /*:string*/, index /*:number*/, text /*:string*/) /*:string*/ {
        return this.focus === pane && this.rows[pane] === index ? this.paint(strip(text), STYLE.selected) : text;
    }

    /*
     * status
     * The top line: what the program is doing, and the keys.
     */
    status() /*:string*/ {
        const where = this.paused !== null && this.paused.frames[0] ? ' at ' + shortPath(this.paused.frames[0].path) + ':' + this.paused.frames[0].line : '';
        const state = {
            waiting: 'Waiting for the program'
            , starting: 'Starting'
            , running: 'Running'
            , paused: 'Paused ' + (this.paused !== null ? (this.paused.uncaught ? 'on an uncaught exception' : REASONS[this.paused.reason] || this.paused.reason) : '') + where
            , ended: 'The program is over (Ctrl+Q closes)'
        }[this.state] || this.state;

        const notes = (this.quiet ? ' · busy, or waiting for its own input' : '') + { none: '', uncaught: ' · stops at uncaught exceptions', all: ' · stops at every exception' }[this.exceptions] + (this.active ? '' : ' · breakpoints off');
        const hint = HINT.map(([key, word]) => this.paint(this.terminal && key === 'F11' ? 'F9' : key, STYLE.key) + ' ' + this.paint(word, STYLE.hint)).join('  ');

        return this.paint(' ' + (this.state === 'paused' ? '⏸ ' : this.state === 'running' ? '▶ ' : '■ ') + state + notes, STYLE.status) + '   ' + hint;
    }

    /*
     * helpLines
     * The keys, for F1: each heading, then each line's keys in a column, and what
     * they do with its words to notice in bold.
     */
    helpLines() /*:Array*/ {
        const named = (keys) => keys.join(' / ')
            , width = Math.max(...HELP.filter((entry) => typeof entry !== 'string').map(([keys]) => named(keys).length)) + 2;

        const lines = HELP.map((entry) => {
            if(typeof entry === 'string')
                return this.paint(entry, STYLE.heading);

            const [keys, text] = entry;

            return '  ' + keys.map((key) => this.paint(key, this.terminal && TERMINAL_KEYS.has(key) ? STYLE.hint : STYLE.key)).join(this.paint(' / ', STYLE.hint)) + ' '.repeat(width - named(keys).length) + text.replace(/\*([^*]+)\*/g, (all, word, $$, $_) => this.paint(word, STYLE.keyword));
        });

        if(this.terminal)
            lines.push('', '  ' + this.paint('In Windows Terminal, F11 and Ctrl+, are its own keys (full screen, settings):', STYLE.hint)
                , '  ' + this.paint('use the keys beside them, or unbind them in its settings.', STYLE.hint));

        return lines;
    }

    /*
     * screen
     * The whole window, line by line.
     */
    screen() /*:Array*/ {
        const layout = this.layout();
        const out = [clip(this.status(), layout.width)];

        // The help scrolls when the window is too short for it.
        if(this.help) {
            const lines = this.helpLines()
                , rows = layout.height - 3
                , top = Math.min(this.helpTop, Math.max(0, lines.length - rows))
                , title = "Keys: DevTools' shortcuts" + (lines.length > rows ? ' (lines ' + (top + 1) + '-' + Math.min(lines.length, top + rows) + ' of ' + lines.length + '; Up, Down for more)' : '');

            out.push(...this.box(null, title, layout.width, layout.height - 1, lines.slice(top)));

            return out;
        }

        const watchHeight = Math.max(3, Math.min(this.watches.length + 3, Math.floor(layout.top / 4)));
        const stackHeight = Math.max(4, Math.floor((layout.top - watchHeight) / 3));
        const scopeHeight = layout.top - watchHeight - stackHeight;
        const left = this.box('sources', this.view.path !== null ? shortPath(this.view.path) : 'Sources', layout.left, layout.top, this.sourcesLines(layout.top));
        const right = this.box('watch', 'Watch', layout.right, watchHeight, this.watchLines())
            .concat(this.box('stack', 'Call Stack', layout.right, stackHeight, this.stackLines()))
            .concat(this.box('scope', 'Scope', layout.right, scopeHeight, this.scopeView(scopeHeight)));

        left: for(let index = 0; index < layout.top; ++index)
            out.push(left[index] + right[index]);

        out.push(...this.box('console', 'Console', layout.width, layout.lower, this.consoleLines(layout.lower)));

        return out;
    }

    /*
     * scopeView
     * The Scope pane's lines scrolled so the selected row shows.
     */
    scopeView(height /*:number*/) /*:Array*/ {
        const lines = this.scopeLines()
            , rows = height - 2
            , first = Math.max(0, Math.min(this.rows.scope - rows + 1, lines.length - rows));

        return lines.slice(Math.max(0, first), Math.max(0, first) + rows);
    }
}
