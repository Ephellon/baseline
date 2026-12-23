// @expect-error SyntaxError
// A v-flag class may not mix its set operators (an early error).
const mixed = /[a&&b--c]/v;
