// @expect-error SyntaxError
"use global-scope";
"use es3";

// An ES3 file is passed through unchanged, so nothing could make its names global.
var shared = 1;
