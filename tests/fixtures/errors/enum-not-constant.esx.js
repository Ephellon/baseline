// @expect-error SyntaxError
// A value is a constant: no call.
enum Size { Small = Math.max(1, 2) }
