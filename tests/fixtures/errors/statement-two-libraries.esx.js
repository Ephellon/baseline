// @expect-error SyntaxError
// Two libraries that define the same name.
"use ./modules/statements.bsl";
"use ./modules/again.bsl";
timed("a") log(1);
