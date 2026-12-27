// @expect-error SyntaxError
// A throw expression before `catch` is parenthesized, as before any binary operator (GRAMMAR.md §6.7).
const value = throw new Error("x") catch "fallback";
