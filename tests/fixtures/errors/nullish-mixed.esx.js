// @expect-error SyntaxError
// ?? cannot be mixed with || or && without parentheses (ECMA-262 §13.13).
var a, b, c;
var r = a ?? b || c;
