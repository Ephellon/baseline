// Corpus §18: nullish coalescing and assignment.
log(null ?? "default", void null ?? "default", 0 ?? "no", "" ?? "no", false ?? "no");
log(null ?? null ?? null ?? "last", NaN ?? "nan");

let nca1 = null;   nca1 ??= "filled";
let nca2 = "kept"; nca2 ??= "ignored";
let nca3 = 0;      nca3 ??= "ignored";
log(nca1, nca2, nca3);

// The right side runs only when the left is null or undefined.
var calls = 0;
function f() { calls++; return "f"; }

log(1 ?? f(), calls);
log(null ?? f(), calls);
