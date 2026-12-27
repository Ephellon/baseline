// @expect-error SyntaxError
// `~=` before BigInt arithmetic is a proposal, so "ban proposals" refuses it (CONTRACT.md §4).
"ban proposals";

const sum ~= 1n + 2n;
