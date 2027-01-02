// @expect-error SyntaxError
// An enum's members are all of one kind: numbers, strings or booleans.
enum Mixed { A = 1, B = "b" }
