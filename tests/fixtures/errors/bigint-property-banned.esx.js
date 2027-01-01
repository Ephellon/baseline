// @expect-error SyntaxError
// `~:` is part of the BigInt statements, a proposal, so "ban proposals" makes it an
// error (CONTRACT.md §4).
"ban proposals";

const sizes = { kib ~: 2n ** 10n };
