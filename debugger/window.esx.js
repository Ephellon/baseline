// window.esx.js
// The inspector window's loop: keys come from standard input, one name a line,
// as keys.ps1 writes them (and `tick` ten times a second, `size WxH` when the
// window changes, `terminal` once when a terminal such as Windows Terminal hosts
// it and keeps F11 for itself), the program side's messages from the session's folder, and
// the inspector (inspector.esx.js) is drawn on the console's alternate screen,
// only the lines that changed. A line `wait:MS` pauses the loop, for scripted
// keys. It ends on Ctrl+Q, or when the keys end, and then gives the screen back.

import { createChannel } from './channel.esx.js';
import { Inspector } from './inspector.esx.js';

// How long the program side may be silent before the status says so; while it
// runs it can be busy, or waiting for its own input, and send no heartbeat.
const QUIET = 3000;

// How long a program stopped at a statement may be silent before it counts as
// gone: its window was closed.
const GONE = 15000;

const ESC = '\x1B';

/**
 * Runs the inspector window for one session.
 *
 * @param {string} folder    - the session's folder
 * @param {object} [options] - { width, height: the size before the first `size` line }
 */
export function runWindow(folder /*:string*/, options /*:?object*/ = void null) /*:void*/ {
    const channel = createChannel(folder, 'inspector');
    const out = WScript.StdOut;
    const inspector = new Inspector({
        send: (message) => channel.send(message)
        , width: options != null && options.width ? options.width : 120
        , height: options != null && options.height ? options.height : 30
    });

    let previous = []
        , dirty = true
        , beaten = 0;

    // Draws what changed since the last screen: a line at a time, each placed
    // by row, so the window does not flicker.
    const draw = () => {
        const lines = inspector.screen();
        const whole = lines.length !== previous.length;
        let text = whole ? ESC + '[2J' : '';

        lines.forEach((line, row) => {
            if(whole || line !== previous[row])
                text += ESC + '[' + (row + 1) + ';1H' + line;
        });

        previous = lines;
        dirty = false;

        if(text !== '')
            out.Write(text);
    };

    // What the program side sent since the last look.
    const read = () => {
        reading: for(let message = channel.receive(); message !== null; message = channel.receive()) {
            inspector.message(message);
            dirty = true;
        } // :reading

        const quiet = !channel.alive(QUIET) && inspector.state === 'running';

        if(quiet !== inspector.quiet) {
            inspector.quiet = quiet;
            dirty = true;
        }

        if(inspector.state === 'paused' && !channel.alive(GONE)) {
            inspector.message({ type: 'ended', error: { name: 'Error', message: 'the program stopped answering; its window may have closed' }, failure: null });
            dirty = true;
        }
    };

    out.Write(ESC + '[?1049h' + ESC + '[?25l' + ESC + ']0;baseline inspector' + '\x07');

    try {
        channel.beat();

        keys: while(!inspector.done && !WScript.StdIn.AtEndOfStream) {
            const line = WScript.StdIn.ReadLine();
            const size = /^size (\d+)x(\d+)$/.exec(line);

            if(Date.now() - beaten >= 1000) {
                beaten = Date.now();
                channel.beat();
            }

            if(line === 'tick') {
                read()
            } else if(line === 'terminal') {
                inspector.terminal = true;
                dirty = true;
            } else if(size !== null) {
                inspector.width = Number(size[1]);
                inspector.height = Number(size[2]);
                previous = [];
                dirty = true;
            } else if(line.startsWith('wait:')) {
                WScript.Sleep(Number(line.slice(5)) || 0);
                read();
            } else if(line.startsWith('code:')) {
                inspector.key('text:' + String.fromCharCode(parseInt(line.slice(5), 16)));
                dirty = true;
            } else if(line !== '') {
                inspector.key(line);
                read();
                dirty = true;
            }

            if(dirty)
                draw();
        } // :keys
    } finally {
        // Keys that end, or a failure here, let the program go on undebugged.
        if(true
            && !inspector.done
            && inspector.state !== 'ended'
            && inspector.state !== 'waiting'
        ) {
            try {
                channel.send({ type: 'detach' });
            } catch(error) {
                /* INTENTIONALLY LEFT BLANK: the session's folder is gone */
            }
        }

        out.Write(ESC + '[0m' + ESC + '[?25h' + ESC + '[?1049l');

        // The side that finishes last clears the session's folder.
        if(inspector.state === 'ended' || !channel.alive(Infinity))
            channel.remove();
        else
            channel.leave();
    }
}
