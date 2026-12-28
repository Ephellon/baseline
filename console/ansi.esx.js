// ansi.esx.js
// Terminal styling for the console: SGR escape sequences (ECMA-48 §8.3.117 SELECT
// GRAPHIC RENDITION), which the Windows console interprets when virtual terminal
// processing is on, and a reader for the CSS subset the console's %c directive
// accepts.

export const ESC = '\x1B';

export const RESET = ESC + '[0m';

// COLORS maps each color name to its SGR foreground parameter. The "dark" names are
// the eight standard colors (30-37) and the plain names their bright counterparts
// (90-97); gray is standard white (37) and darkgray bright black (90), as the Windows
// console names its sixteen colors. CSS's grey spellings name the same two colors.
export const COLORS = {
    'black':         30
    , 'darkred':     31
    , 'maroon':      31
    , 'darkgreen':   32
    , 'darkyellow':  33
    , 'orange':      33
    , 'darkblue':    34
    , 'darkmagenta': 35
    , 'purple':      35
    , 'darkcyan':    36
    , 'gray':        37
    , 'grey':        37
    , 'darkgray':    90
    , 'darkgrey':    90
    , 'red':         91
    , 'green':       92
    , 'yellow':      93
    , 'blue':        94
    , 'magenta':     95
    , 'cyan':        96
    , 'white':       97
    , 'default':     39
};

// STYLES maps each text attribute to its SGR parameter.
export const STYLES = {
    'bold':        1
    , 'dim':       2
    , 'italic':    3
    , 'underline': 4
    , 'blink':     5
    , 'inverse':   7
    , 'hidden':    8
    , 'strike':    9
};

// SEQUENCE matches one escape sequence: a control sequence (ECMA-48 §5.4: ESC [,
// parameter bytes 0x30-0x3F, intermediate bytes 0x20-0x2F, one final byte
// 0x40-0x7E), an operating system command ended by BEL or ESC \ (§8.3.89, used for
// hyperlinks), or any other escape (ESC, intermediate bytes, one final byte).
const SEQUENCE = /\x1B(?:\[[0-?]*[ -\/]*[@-~]|\][^\x07\x1B]*(?:\x07|\x1B\\)?|[ -\/]*[0-~])/g;

// SGR_SEQUENCE matches one SGR control sequence and captures its parameters.
const SGR_SEQUENCE = /\x1B\[([0-9;:]*)m/g;

// HEX_COLOR matches #rgb and #rrggbb; RGB_COLOR matches rgb(r, g, b) with numbers or percentages.
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_COLOR = /^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*(?:[,\/]\s*[\d.]+%?\s*)?\)$/i;

/*
 * sgr
 * Builds the control sequence that sets the given SGR parameters.
 *
 * Input:  parameters — SGR parameters joined by ";", e.g. "1;93"
 * Output: the escape sequence, e.g. "\x1B[1;93m"
 */
export function sgr(parameters /*:string*/) /*:string*/ {
    return ESC + '[' + parameters + 'm';
}

/*
 * endsStyle
 * Whether an SGR sequence with these parameters switches off a style set before it:
 * a full reset (no parameters, or 0), the default colors (39, 49), or the
 * attribute resets (22-29).
 */
function endsStyle(parameters /*:string*/) /*:boolean*/ {
    reading: for(const parameter of parameters.split(';')) {
        const code = parameter === '' ? 0 : parseInt(parameter, 10);

        if(false
            || code === 0 /* reset */
            || code === 39 /* default foreground */
            || code === 49 /* default background */
            || (code >= 22 /* normal intensity */ && code <= 29 /* not crossed out */)
        )
            return true;
    } // :reading

    return false;
}

/*
 * paint
 * Wraps text in an SGR style and resets afterwards. A reset inside the text (from
 * text that was styled already) would end this style early, so the style is set
 * again after each one: painting a message yellow keeps the colors of the values
 * inside it and the yellow between them.
 *
 * Input:  text       — the text to style
 *         parameters — SGR parameters ("93", "3;91"), or "" for no style
 * Output: the styled text; the text unchanged when parameters is empty
 */
export function paint(text /*:string*/, parameters /*:string*/) /*:string*/ {
    if(!parameters)
        return text;

    const open = sgr(parameters);

    return open + text.replace(SGR_SEQUENCE, function($0, $1, $$, $_) {
        return endsStyle($1)
            ? $0 + open
            : $0;
    }) + RESET;
}

/*
 * strip
 * Removes every escape sequence, leaving the text a reader sees.
 */
export function strip(text /*:string*/) /*:string*/ {
    return text.replace(SEQUENCE, '');
}

/*
 * visibleLength
 * The number of characters text takes on screen once escape sequences are removed.
 */
export function visibleLength(text /*:string*/) /*:number*/ {
    return strip(text).length;
}

/*
 * channel
 * Reads one rgb() component, a number from 0 to 255 or a percentage.
 */
function channel(text /*:string*/) /*:number*/ {
    const value = text.endsWith('%')
        ? parseFloat(text) * 255 / 100
        : parseFloat(text);

    return Math.max(0, Math.min(255, Math.round(value)));
}

/*
 * colorParameters
 * The SGR parameters for a color: a name from COLORS, #rgb, #rrggbb or rgb(r, g, b).
 * Named colors use the 16-color codes; the others use 24-bit color (38;2;r;g;b).
 *
 * Input:  color      — the color text
 *         background — true for the background color
 * Output: the parameters, or "" when the color is not recognized
 *
 * Example: colorParameters("yellow")         →  "93"
 *          colorParameters("#0f8", true)     →  "48;2;0;255;136"
 */
export function colorParameters(color /*:string*/, background /*:?boolean*/) /*:string*/ {
    const name  = color.trim().toLowerCase().replace(/^light/, '')
        , shift = background ? 10 : 0
        , hex   = HEX_COLOR.exec(name)
        , rgb   = RGB_COLOR.exec(name);

    let red
        , green
        , blue;

    if(Object.prototype.hasOwnProperty.call(COLORS, name))
        return String(COLORS[name] + shift);

    if(hex != null) {
        const digits = hex[1].length === 3
            ? hex[1].replace(/./g, function($0, $$, $_) { return $0 + $0 })
            : hex[1];

        red   = parseInt(digits.slice(0, 2), 16);
        green = parseInt(digits.slice(2, 4), 16);
        blue  = parseInt(digits.slice(4, 6), 16);
    } else if(rgb != null) {
        red   = channel(rgb[1]);
        green = channel(rgb[2]);
        blue  = channel(rgb[3]);
    } else {
        return ''
    }

    return [38 + shift, 2, red, green, blue].join(';');
}

/*
 * styleParameters
 * The SGR parameters for a list of color and attribute names, separated by
 * spaces: "yellow", "italic yellow", "bold #ff8800".
 * Unknown names are skipped.
 */
export function styleParameters(names /*:string*/) /*:string*/ {
    const out = [];

    naming: for(const name of names.split(/\s+/)) {
        if(name === '')
            continue naming;

        if(Object.prototype.hasOwnProperty.call(STYLES, name)) {
            out.push(String(STYLES[name]));

            continue naming;
        }

        const color = colorParameters(name);

        if(color !== '')
            out.push(color);
    } // :naming

    return out.join(';');
}

/*
 * cssParameters
 * Reads the CSS a %c directive gives and returns the SGR parameters a terminal can
 * show of it: color, background / background-color, font-weight (bold, bolder, or
 * 600 and up), font-style (italic, oblique) and text-decoration / text-decoration-line
 * (underline, line-through). Every other declaration is ignored, as a terminal has
 * no way to show it.
 *
 * Input:  css — declarations, e.g. "color: red; font-weight: bold"
 * Output: the parameters, e.g. "91;1", or "" when nothing applies
 */
export function cssParameters(css /*:string*/) /*:string*/ {
    const out = [];

    declarations: for(const declaration of css.split(';')) {
        const colon = declaration.indexOf(':');

        if(colon < 0)
            continue declarations;

        const property = declaration.slice(0, colon).trim().toLowerCase()
            , value    = declaration.slice(colon + 1).trim().toLowerCase();

        let parameters = '';

        switch(property) {
            case 'color': {
                parameters = colorParameters(value)
            } break;

            case 'background':
            case 'background-color': {
                parameters = colorParameters(value, true)
            } break;

            case 'font-weight': {
                if(false
                    || value === 'bold'
                    || value === 'bolder'
                    || parseInt(value, 10) >= 600
                )
                    parameters = String(STYLES.bold);
            } break;

            case 'font-style': {
                if(/^(italic|oblique)\b/.test(value))
                    parameters = String(STYLES.italic);
            } break;

            case 'text-decoration':
            case 'text-decoration-line': {
                const lines = [];

                if(/\bunderline\b/.test(value))
                    lines.push(String(STYLES.underline));

                if(/\bline-through\b/.test(value))
                    lines.push(String(STYLES.strike));

                parameters = lines.join(';');
            } break;
        } // :declarations | switch property

        if(parameters !== '')
            out.push(parameters);
    } // :declarations

    return out.join(';');
}
