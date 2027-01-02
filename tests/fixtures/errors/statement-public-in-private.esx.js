// @expect-error SyntaxError
// public inside a private interface.
"use ./modules/public-in-private.bsl";
log(1);
