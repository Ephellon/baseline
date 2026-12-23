// Corpus §10: optional chaining.
const deep = { a: { b: { c: 42 } } };

log(deep?.a?.b?.c, deep?.x?.y?.z, deep?.a?.arr?.[0]);
log(deep?.a?.b?.toString?.(), deep?.fn?.());

const ocArr  = [1, 2, 3];
log(ocArr?.[1]?.toString?.(16)?.toUpperCase?.());

function maybeNull(v) { return v?.toString(); }
log(maybeNull(null), maybeNull(12));

// Calls keep their `this`, including through parentheses.
var obj = { n: 1, m() { return this.n; } };
log(obj?.m(), obj.m?.(), (obj?.m)());
