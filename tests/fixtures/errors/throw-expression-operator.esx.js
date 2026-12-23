// @expect-error SyntaxError
// A binary operator after a throw expression's operand needs parentheses:
// `throw a + b` could mean either grouping.
const pick = (a, b) => a ?? throw a + b;
