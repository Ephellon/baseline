// @wsh-only
// abort.esx.js
// fetch() with a signal: one already aborted rejects at once, and one aborted while a
// web request waits stops it. This folder has no AbortController, and Node's fetch
// takes only its own AbortSignal, so the signal here is a small one of the fixture's.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));
const SERVER = 'http://127.0.0.1:47913';

/*
 * signal
 * An object shaped like an AbortSignal, and the abort that fires it.
 */
const signal = () => {
    const listeners = [];
    const object    = {
        aborted: false
        , reason: undefined
        , addEventListener(type, listener) {
            if(type === 'abort')
                listeners.push(listener);
        }
    };

    const abort = (reason) => {
        object.aborted = true;
        object.reason = reason;

        for(const listener of listeners)
            listener();
    };

    return { object, abort };
};

const early = signal();

early.abort(new RangeError('given up'));

try {
    await fetch(SERVER + '/text', { signal: early.object });
} catch(error) {
    say('already aborted', error.name, error.message);
}

const late    = signal();
const started = Date.now();

setTimeout(() => late.abort(new RangeError('too slow')), 50);

try {
    await fetch(SERVER + '/slow', { signal: late.object });
    say('aborted later', 'not stopped');
} catch(error) {
    say('aborted later', error.name, error.message, Date.now() - started < 250);
}

const file = signal();

file.abort(new RangeError('no file wanted'));

try {
    await fetch('data:,unread', { signal: file.object });
} catch(error) {
    say('data aborted', error.name, error.message);
}

say('request signal', new Request(SERVER, { signal: late.object }).signal === late.object, new Request(SERVER).signal);
