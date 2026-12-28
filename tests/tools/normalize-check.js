// normalize-check.js
// Checks baseline's String.prototype.normalize against Node's: every code
// point in all four forms, then random sequences of the code points that
// decompose, compose or combine. baseline.js runs in a vm context, where its
// normalize replaces the engine's; Node's own is the reference (UAX #15 at
// Node's Unicode version, which unicode-tables.js pins).
//
// Usage: node tests/tools/normalize-check.js [rounds]     (about four minutes)

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const context = vm.createContext({});

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'baseline.js'), 'utf8'), context);

const ours   = vm.runInContext('(function(text, form) { return String.prototype.normalize.call(text, form); })', context);
const forms  = ['NFC', 'NFD', 'NFKC', 'NFKD'];
const rounds = Number(process.argv[2] || 200000);
const hex    = (text) => [...text].map((each) => each.codePointAt(0).toString(16)).join(' ');

let checks = 0, failures = 0;

/*
 * check
 * Compares one string in all four forms.
 */
function check(text) {
    forms: for(const form of forms) {
        const want = text.normalize(form), got = ours(text, form);

        checks++;

        if(want !== got && failures++ < 20)
            console.log(`FAIL  ${form} of ${hex(text)}: expected ${hex(want)}, got ${hex(got)}`);
    }
}

cps: for(let cp = 0; cp < 0x110000; cp++)
    check(String.fromCodePoint(cp));

// The code points normalization touches, and the starters they begin with.
const pool = [];

cps: for(let cp = 0; cp < 0x110000; cp++) {
    const text = String.fromCodePoint(cp);

    if((cp < 0xD800 || cp > 0xDFFF) && (text.normalize('NFKD') !== text || /\p{M}/u.test(text) || (cp >= 0x1100 /* <HANGUL CHOSEONG KIYEOK> */ && cp <= 0x11FF /* <HANGUL JONGSEONG SSANGNIEUN> */) || (cp >= 0xAC00 /* <HANGUL SYLLABLE GA> */ && cp < 0xAC00 + 200)))
        pool.push(cp, text.normalize('NFD').codePointAt(0));
}

// A fixed linear congruential sequence, so a failure can be reproduced.
let seed = 12345;
const random = (limit) => Math.floor((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 * limit);

rounds: for(let round = 0; round < rounds; round++) {
    let text = '';

    lengths: for(let length = 1 + random(6); length > 0; length--)
        text += String.fromCodePoint(pool[random(pool.length)]);

    check(text);
}

texts: for(const text of ['a\ud800́', '\udc00́', '\ud800', ''])
    check(text);

console.log(`${checks - failures} of ${checks} normalize checks pass`);
process.exitCode = failures === 0 ? 0 : 1;
