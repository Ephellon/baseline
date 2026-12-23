// `??` binds more loosely than `+`: a + b ?? c is (a + b) ?? c.
// The Nov 26 build produced a + (b ?? c). Each value below differs between the two groupings.
var a = 1, b = null, c = 3, s = "x", u;

log(a + b ?? c);
log(a ?? b + c);
log(s + u ?? "d");
