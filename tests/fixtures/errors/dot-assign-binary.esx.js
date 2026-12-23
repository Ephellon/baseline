// @expect-error SyntaxError
// The right side of .= is a member/call chain only (GRAMMAR.md §6.3).
var a = "x";
a .= length + 1;
