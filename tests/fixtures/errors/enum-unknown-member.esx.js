// @expect-error SyntaxError
// A read by name through the enum's own name is of a member it declares.
enum Direction { Up, Down }
Direction.Upp;
