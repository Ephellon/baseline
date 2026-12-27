// @expect-error SyntaxError
// A string alone after `~=` would read as its old raw string (GRAMMAR.md §6.8): write `= @"..."`.
const name ~= "abc";
