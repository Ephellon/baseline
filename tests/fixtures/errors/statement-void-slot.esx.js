// @expect-error SyntaxError
// A void slot takes a name.
"use ./modules/statements.bsl";
squares("sq" of 4) log(1);
