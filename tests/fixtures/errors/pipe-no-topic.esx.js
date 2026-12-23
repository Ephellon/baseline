// @expect-error SyntaxError
// A pipe body must use the topic % at least once (GRAMMAR.md §6.1).
var r = 1 |> Math.abs(2);
