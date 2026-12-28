// program.esx.js
// The program's side of `xscript //debugger FILE`: it runs FILE under baseline's
// debug core (baseline.debug), and at each stop tells the inspector window where
// the program is, then does what the inspector asks (show a frame's scopes,
// expand an object, evaluate code, set breakpoints) until it says how to go on.
// The two talk through a folder (channel.esx.js).
//
// The messages it sends:
//   hello   { path, source }              before the program starts
//   paused  { reason, exception, uncaught, frames, scopes, scripts }
//   resumed { action }
//   reply   { id, result } or { id, error }
//   ended   { value } or { error }
// and the ones it takes:
//   start   { breakpoints, exceptions }   after hello; the program then starts
//   continue, into, over, out             go on from a stop
//   request { id, method, params }        scopes { frame }, properties { handle },
//                                         getter { handle, name }, evaluate { frame,
//                                         code }, source { path }, scripts {}
//   setBreakpoint { path, line, condition }, clearBreakpoint { path, line },
//   exceptions { mode }, pause, detach    mode: 'none', 'uncaught' or 'all'
//
// A value is sent as { type, description } (and the text itself for a string),
// with a handle for an object or function, which properties and getter take
// while the program stays stopped. The program stops before its first
// statement, so breakpoints can be set before anything runs.

import { createChannel } from './channel.esx.js';
import { inspect, isHost } from '../console/inspect.esx.js';
import '../console/inspect-com.esx.js';

// How long a heartbeat may be old before the other window counts as closed,
// and the most own properties one object sends.
const STALE      = 10000;
const MAX_KEYS   = 1000;
const MAX_STRING = 10000;

/*
 * Handles
 * The objects sent while the program is stopped, by number, an object sent
 * again keeping its number, so that the inspector can ask for the same scopes
 * again and keep what it unfolded; a new stop starts over, as Chrome's object
 * ids do.
 */
class Handles {
    #objects = [];
    #numbers = new Map();

    add(value /*:any*/) /*:number*/ {
        let handle = this.#numbers.get(value);

        if(handle === void null) {
            handle = this.#objects.push(value) - 1;
            this.#numbers.set(value, handle);
        }

        return handle;
    }

    get(handle /*:number*/) /*:any*/ {
        if(!(handle >= 0 && handle < this.#objects.length))
            throw new RangeError('No object ' + handle + ' at this stop');

        return this.#objects[handle];
    }

    clear() /*:void*/ {
        this.#objects = [];
        this.#numbers = new Map();
    }
}

/*
 * describe
 * A value's one-line description, as the console writes it, shortened.
 */
function describe(value /*:any*/) /*:string*/ {
    let text;

    try {
        text = inspect(value, { depth: 0, maxItems: 5, maxStringLength: 40 });
    } catch(error) {
        text = '(' + typeof value + ')';
    }

    return text.length > 200 ? text.slice(0, 199) + '…' : text;
}

/*
 * describeFunction
 * An interpreted function as Chrome names one, `ƒ total(list)` or `class Shop`,
 * and where it was written; any other function as the console describes it.
 */
function describeFunction(fn /*:function*/) /*:object*/ {
    const info = baseline.debug.functionInfo(fn);

    if(info === null)
        return { description: describe(fn), location: null };

    return {
        description: info.kind === 'class' ? 'class ' + info.name : (info.async ? 'async ' : '') + 'ƒ ' + (info.generator ? '*' : '') + info.name + '(' + info.params + ')'
        , location: info.line != null ? { path: info.path, line: info.line, column: info.column } : null
    };
}

/*
 * prototypeName
 * A prototype as Chrome shows it in [[Prototype]]: its constructor's name
 * (`Object`, `Array`, `Shop`), from the source text when JScript's own
 * constructors have no `name`; null to leave the console's description.
 */
function prototypeName(proto /*:any*/) /*:?string*/ {
    try {
        const maker = proto !== null && Object.prototype.hasOwnProperty.call(proto, 'constructor') ? proto.constructor : void null;

        if(typeof maker !== 'function')
            return null;

        if(typeof maker.name === 'string' && maker.name !== '')
            return maker.name;

        const written = /^\s*(?:function|class)\s*([\w$]+)/.exec(Function.prototype.toString.call(maker));

        return written !== null ? written[1] : null;
    } catch(error) {
        return null;
    }
}

/*
 * remote
 * A value as the inspector receives it.
 */
function remote(value /*:any*/, handles /*:Handles*/) /*:object*/ {
    const type = value === null ? 'null' : typeof value;

    if(type === 'function')
        return Object.assign({ type, handle: handles.add(value), host: false }, describeFunction(value));

    if(type === 'object')
        return { type, handle: handles.add(value), description: describe(value), host: isHost(value) };

    if(type === 'string')
        return { type, value: value.length > MAX_STRING ? value.slice(0, MAX_STRING) : value, description: describe(value), shortened: value.length > MAX_STRING };

    return { type, description: describe(value) };
}

/*
 * errorOf
 * An error as a reply's error: its name and message, as far as they can be read.
 */
function errorOf(error /*:any*/) /*:object*/ {
    try {
        return { name: error != null && error.name !== void null ? String(error.name) : 'Error', message: error != null && error.message !== void null ? String(error.message) : String(error) };
    } catch(failure) {
        return { name: 'Error', message: '(an error that cannot be read)' };
    }
}

/*
 * properties
 * An object's own properties, a getter's value left unread, then its
 * [[Prototype]]; a Map's or Set's entries too. A COM collection gives its
 * items, which JScript enumerates.
 */
function properties(object /*:any*/, handles /*:Handles*/) /*:Array*/ {
    const out = [];

    if(isHost(object)) {
        try {
            items: for(const item of object) {
                if(out.length >= MAX_KEYS)
                    break items;

                out.push({ name: String(out.length), value: remote(item, handles) });
            } // :items
        } catch(error) {
            /* INTENTIONALLY LEFT BLANK: a COM object that is no collection */
        }

        return out;
    }

    const keys = Reflect.ownKeys(object);

    keys: for(const key of keys) {
        if(out.length >= MAX_KEYS) {
            out.push({ name: '…', more: keys.length - MAX_KEYS });

            break keys;
        }

        const descriptor = Object.getOwnPropertyDescriptor(object, key);
        const name = typeof key === 'symbol' ? key.toString() : key;

        if(descriptor === void null)
            continue keys;

        if('get' in descriptor || 'set' in descriptor)
            out.push({ name, getter: descriptor.get !== void null, setter: descriptor.set !== void null, enumerable: descriptor.enumerable });
        else
            out.push({ name, value: remote(descriptor.value, handles), enumerable: descriptor.enumerable });
    } // :keys

    if(object instanceof Map || object instanceof Set)
        out.push({ name: '[[Entries]]', value: remote([...object], handles) });

    const proto = Object.getPrototypeOf(object);
    const value = remote(proto, handles);
    const named = prototypeName(proto);

    out.push({ name: '[[Prototype]]', value: named !== null ? Object.assign(value, { description: named }) : value });

    return out;
}

/*
 * scopesOf
 * A frame's scopes as the inspector receives them.
 */
function scopesOf(event /*:object*/, frame /*:number*/, handles /*:Handles*/) /*:Array*/ {
    return event.scopes(frame).map((scope) => scope.variables === void null
        ? { kind: scope.kind, name: scope.name, object: remote(scope.object, handles) }
        : { kind: scope.kind, name: scope.name, variables: scope.variables.map((variable) => ({ name: variable.name, uninitialized: variable.uninitialized, value: variable.uninitialized ? { type: 'undefined', description: '<uninitialized>' } : remote(variable.value, handles) })) });
}

/*
 * ProgramSide
 * The controller baseline.debug calls, and what it does for the inspector.
 */
class ProgramSide {
    #channel;
    #handles = new Handles();
    #event = null;
    #lastBeat = 0;
    #detached = false;
    #stale;

    constructor(channel /*:object*/, stale /*:number*/) {
        this.#channel = channel;
        this.#stale   = stale;
    }

    /*
     * beat
     * The heartbeat, at most once a second.
     */
    beat() /*:void*/ {
        if(Date.now() - this.#lastBeat >= 1000) {
            this.#lastBeat = Date.now();
            this.#channel.beat();
        }
    }

    /*
     * paused
     * A stop: tells the inspector, then answers it until it says how to go on.
     * A closed inspector window lets the program run on, detached.
     */
    paused(event /*:object*/) /*:string*/ {
        this.#event = event;
        this.#handles.clear();
        this.#channel.send({
            type: 'paused'
            , reason: event.reason
            , exception: event.reason === 'exception' ? remote(event.exception, this.#handles) : null
            , uncaught: event.uncaught === true
            , frames: event.frames
            , scopes: scopesOf(event, 0, this.#handles)
            , scripts: baseline.debug.scripts().map((script) => script.path)
        });

        try {
            waiting: while(true) {
                const message = this.#channel.wait(null, () => {
                    this.beat();

                    return this.#channel.alive(this.#stale);
                });

                if(message === null) {
                    this.detach();

                    return 'continue';
                }

                const action = this.handle(message, true);

                if(action !== null) {
                    this.#channel.send({ type: 'resumed', action });

                    return action;
                }
            } // :waiting
        } finally {
            this.#event = null;
            this.#handles.clear();
        }
    }

    /*
     * poll
     * While the program runs: what the inspector sent meanwhile.
     */
    poll() /*:void*/ {
        this.beat();

        reading: for(let message = this.#channel.receive(); message !== null; message = this.#channel.receive()) {
            this.handle(message, false);

            if(this.#detached)
                break reading;
        } // :reading
    }

    /*
     * handle
     * One message from the inspector; the action that ends a stop, or null.
     */
    handle(message /*:object*/, stopped /*:boolean*/) /*:?string*/ {
        switch(message.type) {
            case 'continue':
            case 'into':
            case 'over':
            case 'out': {
                return stopped ? message.type : null
            }

            case 'request': {
                this.reply(message, stopped)
            } break;

            case 'setBreakpoint': {
                baseline.debug.setBreakpoint(message.path, message.line, message.condition || null)
            } break;

            case 'clearBreakpoint': {
                baseline.debug.clearBreakpoint(message.path, message.line)
            } break;

            case 'exceptions': {
                baseline.debug.pauseOnExceptions(message.mode)
            } break;

            case 'pause': {
                baseline.debug.pause()
            } break;

            case 'detach': {
                this.detach();

                return stopped ? 'continue' : null;
            }
        } // :switch message.type

        return null;
    }

    /*
     * reply
     * Answers one request, or says why it cannot.
     */
    reply(message /*:object*/, stopped /*:boolean*/) /*:void*/ {
        const params = message.params || {};
        let result;

        try {
            switch(message.method) {
                case 'scripts': {
                    result = baseline.debug.scripts().map((script) => script.path)
                } break;

                case 'source': {
                    const script = baseline.debug.scripts().find((script) => script.path.toLowerCase() === String(params.path).toLowerCase());

                    if(script === void null)
                        throw new Error('No script ' + params.path);

                    result = script.source;
                } break;

                default: {
                    if(!stopped)
                        throw new Error('The program is running; ' + message.method + ' works while it is stopped');

                    result = this.whileStopped(message.method, params);
                } break;
            } // :switch message.method

            this.#channel.send({ type: 'reply', id: message.id, result });
        } catch(error) {
            this.#channel.send({ type: 'reply', id: message.id, error: errorOf(error) });
        }
    }

    /*
     * whileStopped
     * The requests that need the program stopped.
     */
    whileStopped(method /*:string*/, params /*:object*/) /*:any*/ {
        switch(method) {
            case 'scopes': {
                return scopesOf(this.#event, params.frame | 0, this.#handles)
            }

            case 'properties': {
                return properties(this.#handles.get(params.handle), this.#handles)
            }

            case 'getter': {
                return remote(this.#handles.get(params.handle)[params.name], this.#handles)
            }

            case 'evaluate': {
                let value;

                try {
                    value = this.#event.evaluate(params.frame | 0, String(params.code));
                } catch(error) {
                    return { thrown: true, error: errorOf(error), value: remote(error, this.#handles) };
                }

                return { thrown: false, value: remote(value, this.#handles) };
            }
        } // :switch method

        throw new Error('No request ' + method);
    }

    /*
     * detach
     * Stops debugging; the program runs on as it would have without it.
     */
    detach() /*:void*/ {
        this.#detached = true;
        baseline.debug.detach();
    }

    /*
     * ended
     * Tells the inspector how the program finished.
     */
    ended(outcome /*:object*/) /*:void*/ {
        this.#handles.clear();

        try {
            this.#channel.send(outcome.threw
                ? { type: 'ended', error: errorOf(outcome.error), failure: baseline.debug.failure != null ? errorOf(baseline.debug.failure) : null }
                : { type: 'ended', value: remote(outcome.value, this.#handles), failure: baseline.debug.failure != null ? errorOf(baseline.debug.failure) : null });
        } catch(error) {
            /* INTENTIONALLY LEFT BLANK: the session's folder is gone */
        }
    }
}

/**
 * Runs a file under the debugger, talking to the inspector through `folder`:
 * says hello, waits for the inspector's start (up to `wait` ms, 60 s by
 * default), runs the file as a module from its first statement, then the
 * timers and promise callbacks it left, and tells the inspector how it ended.
 * The program's own error is thrown again once the inspector has it.
 *
 * @param {string} path      - the file to run
 * @param {string} folder    - the session's folder
 * @param {object} [options] - { wait: ms to wait for the inspector, stale: ms of
 *                             silence after which the inspector counts as closed }
 * @returns {*} the program's completion value
 */
export function debugFile(path /*:string*/, folder /*:string*/, options /*:?object*/ = void null) /*:any*/ {
    const channel = createChannel(folder, 'program');
    const source  = baseline.loader(path);
    const side    = new ProgramSide(channel, options != null && options.stale != null ? options.stale : STALE);

    channel.beat();
    channel.send({ type: 'hello', path, source });

    const start = channel.wait(options != null && options.wait != null ? options.wait : 60000, () => {
        side.beat();

        return true;
    });

    if(start === null || start.type !== 'start')
        throw new Error("The inspector did not start");

    baseline.debug.attach(side, { pauseOnEntry: true });

    points: for(const point of start.breakpoints || [])
        baseline.debug.setBreakpoint(point.path, point.line, point.condition || null);

    baseline.debug.pauseOnExceptions(start.exceptions);

    let value;

    // The side that finishes last clears the session's folder; a window
    // closed without leaving is swept later (xscript's debugTarget).
    const finish = (outcome) => {
        side.ended(outcome);
        baseline.debug.detach();

        if(channel.alive(Infinity))
            channel.leave();
        else
            channel.remove();
    };

    try {
        value = baseline.eval(source, { use: ['module'], path });
        baseline.drain();
    } catch(error) {
        finish({ threw: true, error });

        throw error;
    }

    finish({ threw: false, value });

    return value;
}
