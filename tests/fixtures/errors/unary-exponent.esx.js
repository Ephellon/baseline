// @expect-error SyntaxError
// A unary expression cannot be the left operand of ** (ECMA-262 §13.6).
var x = 2;
var r = -x ** 2;
