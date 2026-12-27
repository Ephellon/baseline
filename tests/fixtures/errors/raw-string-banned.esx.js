// @expect-error SyntaxError
// A raw string literal is a proposal, so "ban proposals" refuses it (CONTRACT.md §4).
"ban proposals";

const path = @"C:\temp";
