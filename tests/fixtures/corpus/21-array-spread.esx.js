// Corpus §21: spread in arrays, calls, and new.
const sp1 = [1, 2]
    , sp2 = [3, 4];

const sp3   = [...sp1, ...sp2];
const sp4   = [0, ...sp1, 99, ...sp2, 100];

log(sp3, sp4, Math.max(...sp3), Math.min(...[5, 3, 8, 1]));

function spFn(a, b, c) { return a + b + c; }
log(spFn(...[10, 20, 30]));

class SpreadBase {
    constructor(x, y) { this.x = x; this.y = y; }
}

const spInstance = new SpreadBase(...[3, 4]);
log(spInstance.x, spInstance.y);

log([..."hi"], [...new Set([1, 1, 2])]);

// A hole stays a hole in a literal but becomes undefined when spread.
log([1, , 3].length, [1, , 3], [...[1, , 3]]);
