// palette.esx.js
// The colors of the language definitions in this folder. They come from the
// highlight folder's COLORS, which pairs each kind of word with a color name, so
// one table colors both `xscript //highlight` and the code in a Markdown file:
// change a color there, and it changes here too. A definition picks kinds
// (keyword, string, type, ...), never colors.

import { COLORS, PALETTE, STYLES } from '../../highlight/highlight.esx.js';

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// The SGR parameters for each kind, made once.
const PARAMETERS = new Map();

/**
 * The SGR parameters for one kind of token: its color in COLORS, with any styles
 * in front of it ('bold purple' is "1;35").
 *
 * @param {string} kind - keyword, string, number, constant, comment, function,
 *                        type, operator, variable, or plain
 * @returns {string} the parameters, or "" for no style
 */
export function styleFor(kind /*:string*/) /*:string*/ {
    if(PARAMETERS.has(kind))
        return PARAMETERS.get(kind);

    const codes = [];

    names: for(const name of String(own(COLORS, kind) ? COLORS[kind] : 'plain').trim().split(/\s+/)) {
        if(own(STYLES, name))
            codes.push(STYLES[name]);
        else if(own(PALETTE, name) && PALETTE[name] !== null)
            codes.push(PALETTE[name]);
    } // :names

    PARAMETERS.set(kind, codes.join(';'));

    return PARAMETERS.get(kind);
}
