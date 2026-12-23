// @expect-error SyntaxError
// The right side of ~= must be a raw string literal (GRAMMAR.md §6.4).
var a, b = "x";
a ~= b;
