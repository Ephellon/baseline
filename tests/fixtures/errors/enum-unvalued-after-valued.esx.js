// @expect-error SyntaxError
// Once a member has a value, every member after it needs one.
enum Code { A, B, C = 500, D }
