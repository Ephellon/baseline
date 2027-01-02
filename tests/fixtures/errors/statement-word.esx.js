// @expect-error SyntaxError
// A word slot takes one of its words.
"use ./modules/statements.bsl";
gets(xml of Promise.resolve(1)) log(xml);
