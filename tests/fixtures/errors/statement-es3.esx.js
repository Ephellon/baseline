// @expect-error SyntaxError
// A statement library is refused under "use es3" too.
"use es3";
"use ./modules/statements.bsl";
timed("a") log(1);
