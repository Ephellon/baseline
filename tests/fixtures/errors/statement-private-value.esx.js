// @expect-error SyntaxError
// A private value public code can't be given as a literal: a Map.
"use ./modules/statements.bsl";
indexed(index) log(index);
