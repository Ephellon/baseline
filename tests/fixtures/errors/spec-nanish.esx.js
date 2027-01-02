// @expect-error SyntaxError
"use spec";
"use nanish";

// "use nanish" is a dialect that differs from the spec on purpose.
var total = NaN ?? 0;
