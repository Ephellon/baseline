// @expect-error SyntaxError
// A loaded statement's name can't also be a variable.
"use ./modules/statements.bsl";
let timed = 1;
