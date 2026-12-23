// @expect-error SyntaxError
// A flag after the first statement would be a silent no-op, so it is an error (GRAMMAR.md §4).
var a = 1;

"ban eval";
