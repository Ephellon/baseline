// @expect-error SyntaxError
// A use's body can't return: it would leave the function around the use.
"use ./modules/statements.bsl";
function f() {
    timed("a") {
        return 1;
    }
}
