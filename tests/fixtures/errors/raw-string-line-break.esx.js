// @expect-error SyntaxError
// A raw string literal ends on the line it starts (GRAMMAR.md §5.6).
const text = @"first
second";
