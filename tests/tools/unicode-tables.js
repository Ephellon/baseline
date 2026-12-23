// unicode-tables.js
// Regenerates the ID_Start / ID_Continue tables inside baseline.js from Node's own
// Unicode data, replacing the text between the /*@@ID_START@@*/ and
// /*@@ID_CONTINUE@@*/ markers. Run it when the pinned Unicode version changes:
//
//     node tests/tools/unicode-tables.js
//
// The tables are part of baseline.js itself; this script is not a build step.

'use strict';

const fs   = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'baseline.js');

/*
 * ranges
 * Every maximal run of code points matching `pattern`, as [start, end] pairs.
 */
function ranges(pattern) {
    const out = [];
    let   start = -1;

    for(let cp = 0; cp <= 0x110000; cp++) {
        const matches = cp < 0x110000 && pattern.test(String.fromCodePoint(cp));

        if(matches && start < 0)
            start = cp;

        if(!matches && start >= 0) {
            out.push([start, cp - 1]);
            start = -1;
        }
    }

    return out;
}

/*
 * encode
 * The compact table form baseline.js decodes: base-36 start, then "-" and the
 * base-36 length minus one for runs longer than one code point.
 */
function encode(list) {
    return list.map(([start, end]) => start.toString(36) + (start === end ? '' : '-' + (end - start).toString(36))).join(',');
}

let text = fs.readFileSync(FILE, 'utf8');

text = text.replace(/\/\*@@ID_START@@\*\/'[^']*'/, `/*@@ID_START@@*/'${encode(ranges(/\p{ID_Start}/u))}'`);
text = text.replace(/\/\*@@ID_CONTINUE@@\*\/'[^']*'/, `/*@@ID_CONTINUE@@*/'${encode(ranges(/\p{ID_Continue}/u))}'`);
text = text.replace(/Unicode \d+\.\d+, generated/, `Unicode ${process.versions.unicode}, generated`);

fs.writeFileSync(FILE, text);
console.log(`Unicode ${process.versions.unicode} tables written to baseline.js`);
