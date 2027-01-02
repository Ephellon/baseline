// @expect-error SyntaxError
// A value written as a literal is checked while compiling: 20 is past 12.
"use ./modules/statements.bsl";
squares(sq of 20) log(sq);
