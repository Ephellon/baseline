// @expect-error SyntaxError
// A statement library is one of the additions.
"ban proposals";
"use ./modules/statements.bsl";
timed("a") log(1);
