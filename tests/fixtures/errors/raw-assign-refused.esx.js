// @expect-error SyntaxError
// `~=` takes BigInt arithmetic (GRAMMAR.md §6.8). It once read a string alone as a
// raw string (§6.4), so that line is refused rather than read as a string with
// escapes: write `= @"..."` for a raw string.
var folder;
folder ~= "C:\new";
