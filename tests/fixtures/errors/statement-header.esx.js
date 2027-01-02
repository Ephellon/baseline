// @expect-error SyntaxError
// A use fills the header as the definition wrote it: squares(NAME of COUNT).
"use ./modules/statements.bsl";
squares(sq, 4) log(sq);
