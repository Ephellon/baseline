// @expect-error SyntaxError
// ~= is a proposal, so "ban proposals" makes it an error (CONTRACT.md §4).
"ban proposals";

var a;
a ~= "C:\temp";
