// Corpus §15: typeof, including undeclared names and the newer types.
var a = 123
    , b = 456;

log(typeof "hello", typeof 42, typeof true, typeof {}, typeof function() {});
log(typeof undeclaredVariable, typeof (a + b), typeof null);
log(typeof Symbol(), typeof Symbol.iterator, typeof 1n, typeof class {});
