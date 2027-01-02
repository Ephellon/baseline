// @expect-error SyntaxError
// In a use built as a function, a break can't leave the body.
"use ./modules/statements.bsl";
for(;;) {
    gets(json of Promise.resolve(1)) {
        break;
    }
}
