// @expect-error SyntaxError
// A break in the body reaches the caller's loops, and here there is none.
"use ./modules/statements.bsl";
timed("a") {
    break;
}
