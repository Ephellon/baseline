// @expect-error SyntaxError
// The catch operator is a proposal, so "ban proposals" refuses it (CONTRACT.md §4).
"ban proposals";

const value = JSON.parse("{") catch null;
