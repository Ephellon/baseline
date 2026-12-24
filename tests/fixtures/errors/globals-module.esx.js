// @expect-error SyntaxError
"use globals";

// A Module's declarations are its own, so the flag cannot apply.
export const shared = 1;
