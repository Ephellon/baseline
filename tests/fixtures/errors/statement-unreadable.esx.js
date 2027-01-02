// @expect-error SyntaxError
// A library that can't be read.
"use ./modules/missing.bsl";
log(1);
