// @expect-error SyntaxError
// Literals combined are worked out while compiling, and checked.
"use ./modules/statements.bsl";
timed(1 + 2) log(1);
