// A unary operator binds tighter than `??`: -x ?? y is (-x) ?? y.
// The Nov 26 build produced -(x ?? y).
var x = null, y = 7;

log(-x ?? y);
log(typeof x ?? y);
log(!x ?? y);
