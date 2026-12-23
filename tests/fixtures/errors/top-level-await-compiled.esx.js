// @expect-error UnsupportedError
"use module";
// Compiled code cannot express top-level await (CONTRACT.md §5); baseline.eval runs it.
const value = await Promise.resolve(1);

log(value);
