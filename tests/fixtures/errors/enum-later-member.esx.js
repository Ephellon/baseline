// @expect-error SyntaxError
// A value names only the members declared before it.
enum Order { First = Second, Second = 2 }
