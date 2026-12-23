// @wrapped
"use global-scope";

// The compiled run evaluates this Script inside a function; "use global-scope"
// still makes its top-level declarations properties of the global object, as a
// Script's are (§16.1.7).

var counter = 1;
let label = 'let';
const fixed = 3;
class Shape {}

function bump() {
    return ++counter;
}

function* numbers() {
    yield counter;
}

log(globalThis.counter, typeof globalThis.bump, typeof globalThis.numbers, bump(), globalThis.counter);
log(typeof globalThis.label === 'undefined' || globalThis.label === 'let', fixed, typeof Shape);

// Code run later through the global object sees the same bindings.
globalThis.counter = 10;
log(counter, bump(), [...numbers()].join());

// A var declared again keeps the global's value until assigned.
var counter;
log(counter);

// An Annex B block function is a global var, undefined until its block runs.
log(typeof late);
{
    function late() {
        return 'late';
    }
}
log(globalThis.late());

// Blocks keep their own lexical names out of the global object.
{
    let hidden = 1;
    log(hidden, typeof globalThis.hidden);
}

// Hoisting: a function is usable before its declaration.
log(early());

function early() {
    return 'early ' + typeof globalThis.early;
}
