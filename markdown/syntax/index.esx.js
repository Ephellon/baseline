// index.esx.js
// The language definitions: one file per language, all fed through the engine
// in engine.esx.js and painted in the colors of palette.esx.js. JavaScript goes
// to the highlight folder's highlighter instead, which reads it with baseline's
// own lexer, as `xscript //highlight` does; javascript.esx.js stands in where
// baseline is not loaded. Import { highlightCode } (or a language definition)
// from here, or import one language file directly:
//
//   import { highlightCode } from './syntax/index.esx.js';
//   const styled = highlightCode(code, 'python', true);
//
// Language names are case-insensitive, and the usual short names
// (js, py, ts, cpp, cs, golang, rs) work as well as the full ones.

import { createHighlighter } from './engine.esx.js';
import { highlight } from '../../highlight/highlight.esx.js';
import { python } from './python.esx.js';
import { javascript } from './javascript.esx.js';
import { typescript } from './typescript.esx.js';
import { java } from './java.esx.js';
import { cpp } from './cpp.esx.js';
import { csharp } from './csharp.esx.js';
import { sql } from './sql.esx.js';
import { c } from './c.esx.js';
import { rust } from './rust.esx.js';
import { go } from './go.esx.js';
import { bat } from './bat.esx.js';
import { sh } from './sh.esx.js';
import { xml } from './xml.esx.js';
import { html } from './html.esx.js';
import { ps1 } from './ps1.esx.js';

// LANGUAGES maps the names a fenced code block may carry to its
// definition.
export const LANGUAGES = {
    'python': python, 'py': python
    , 'javascript': javascript, 'js': javascript, 'mjs': javascript, 'esx': javascript
    , 'typescript': typescript, 'ts': typescript
    , 'java': java
    , 'c++': cpp, 'cpp': cpp, 'c++17': cpp
    , 'c#': csharp, 'csharp': csharp, 'cs': csharp
    , 'sql': sql
    , 'c': c
    , 'rust': rust, 'rs': rust
    , 'go': go, 'golang': go
    , 'bat': bat, 'cmd': bat, 'batch': bat
    , 'sh': sh, 'bash': sh, 'shell': sh
    , 'xml': xml
    , 'html': html, 'htm': html
    , 'ps1': ps1, 'powershell': ps1
};

// The highlight function of each language, made once.
const HIGHLIGHTERS = new Map();

/**
 * Paints code in the syntax colors of one language, or returns it
 * unchanged when the language is not known.
 *
 * @param {*} code         - the code text
 * @param {*} language     - a fenced block's language name
 * @param {boolean} colors - false for plain text
 * @returns {string} the styled code
 */
export function highlightCode(code /*:any*/, language /*:any*/, colors /*:boolean*/ = true) /*:string*/ {
    const key        = String(language ?? '').trim().toLowerCase().split(/\s+/)[0]
        , definition = LANGUAGES[key];

    if(definition === void null)
        return String(code ?? '');

    if(true
        && definition === javascript
        && typeof baseline !== 'undefined'
        && baseline.internals
    )
        return highlight(String(code ?? ''), { colors }).join('\n');

    let paint = HIGHLIGHTERS.get(definition);

    if(paint === void null) {
        paint = createHighlighter(definition);
        HIGHLIGHTERS.set(definition, paint);
    }

    return paint(code, colors);
}
