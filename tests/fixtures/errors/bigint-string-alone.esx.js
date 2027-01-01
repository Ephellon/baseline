// @expect-error SyntaxError
// A string alone after `~=` is refused, since `~=` once read it as a raw string
// (GRAMMAR.md §6.4, §6.8): write `= "..."`, or `= @"..."` for a raw string.
const name ~= "abc";
