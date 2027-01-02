// @expect-error SyntaxError
// A throw in private code is a SyntaxError at the use: here count.value is undefined.
"use ./modules/statements.bsl";
let many = 4;

squares(sq of many) log(sq);
