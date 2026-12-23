// @expect-error UnsupportedError
// Unicode property escapes need tables the runtime does not carry yet.
const letters = /\p{L}+/u;
