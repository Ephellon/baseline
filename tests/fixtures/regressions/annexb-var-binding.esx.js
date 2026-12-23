// An Annex B block function's var binding (§B.3.2.1) exists, as undefined,
// before the block runs, at the top of a Script and of a function.

log(typeof early, early);
{ function early() { return 1; } }
log(typeof early);
function outer() {
  log(typeof inner, inner);
  if (true) { function inner() {} }
  return typeof inner;
}
log(outer());
