// @expect-error SyntaxError
"use global-scope";

// A Module's declarations are its own, so the flag cannot apply.
export const shared = 1;
