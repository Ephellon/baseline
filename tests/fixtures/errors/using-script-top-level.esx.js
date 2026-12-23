// @expect-error SyntaxError
// `using` is not allowed at the top level of a Script (GRAMMAR.md §6.2).
using resource = { [Symbol.dispose]() {} };
