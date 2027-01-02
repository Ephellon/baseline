// @expect-error SyntaxError
"use crypto";
"use es3";

// An ES3 file is passed through unchanged, so nothing could record the flag.
var shared = 1;
