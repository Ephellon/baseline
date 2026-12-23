// Shorthand properties next to a spread must not leak `{a}` into the ES3 output.
// The Nov 26 build emitted Object.assign({},{a},b), which JScript cannot parse.
var a = 1, b = { c: 2 };
var o = { a, ...b };

log(o);
log({ ...b, a });
