// Each loop iteration gets a fresh binding that closures capture separately,
// and the loop variable does not leak out of the loop.
// The Nov 26 build made k an undeclared global shared by every closure.
var fns = [];

for(const k of [1, 2, 3])
    fns.push(() => k);

log(fns[0](), fns[1](), fns[2]());
log(typeof k);

let counters = [];

for(let i = 0; i < 3; i++)
    counters.push(() => i);

log(counters[0](), counters[1](), counters[2]());
log(typeof i);
