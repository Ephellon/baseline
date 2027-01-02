// @expect-error SyntaxError
// An interface with neither do; nor a try would drop the body.
"use ./modules/drops-body.bsl";
log(1);
