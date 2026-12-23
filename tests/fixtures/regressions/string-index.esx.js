// Indexing a string gives its characters. JScript's own s[i] gives undefined.
var s = "abc", i = 1;

log(s[0], s[i], s[3], s["length"]);
log("xyz"[2]);
