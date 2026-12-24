// recorder.esx.js
// A console for the fixtures whose sink logs each printed line with its log level, so
// a fixture's output shows exactly what the console printed. log() is the test host's.

import { createConsole } from '../../../console/console.esx.js';

/*
 * recording
 * A console that prints through a logging sink.
 *
 * Input:  options — { colors: style the output, mask: rewrites each line before it is
 *                     logged (to hide timings) or returns null to drop it,
 *                     console: createConsole options }
 * Output: the console
 */
export function recording(options /*:?object*/ = {}) /*:object*/ {
    const sink = {
        colors: options.colors === true
        , write(level, text) {
            lines: for(const line of text.split('\n')) {
                const shown = options.mask ? options.mask(line) : line;

                if(shown !== null)
                    log('[' + level + '] ' + shown);
            } // :lines
        }
        , clear() {
            log('[clear]');
        }
    };

    return createConsole(sink, options.console);
}
