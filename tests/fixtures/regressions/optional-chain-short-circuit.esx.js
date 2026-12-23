// When a?. finds null, the whole rest of the chain is skipped, calls and keys included.
// The Nov 26 build called .c() on null.
var a = null, calls = 0;
var o = { f: function() { ++calls; return { g: 1 }; } };

log(a?.b.c());
log(a?.b.c.d.e);
log(o?.f().g, calls);
log(a?.[calls++], calls);
log(a?.b(calls++), calls);
