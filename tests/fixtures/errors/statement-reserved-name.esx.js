// @expect-error SyntaxError
// A statement can't be named for a word that begins a statement of its own.
"use ./modules/reserved-name.bsl";
log(1);
