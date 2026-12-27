// @expect-error SyntaxError
// An arrow function after `catch` is parenthesized (GRAMMAR.md §6.7).
const pick = () => 1;
const value = pick() catch () => 2;
