// Corpus §14: generators, yield*, generator methods, return() and finally.
function* counter(start = 0, end = Infinity) {
    for (let i = start; i <= end; i++) yield i;
}

function* fibonacci() {
    let [fba, fbb] = [0, 1];
    while (true) {
        yield fba;
        [fba, fbb] = [fbb, fba + fbb];
    }
}

function* take(gen, n) {
    let i = 0;
    for (const v of gen) {
        if (i++ >= n) break;
        yield v;
    }
}

function* flatten(arr) {
    for (const item of arr) {
        if (Array.isArray(item)) yield* flatten(item);
        else yield item;
    }
}

const genExpr = function*(n) { yield n; yield n * 2; };

class InfiniteRange {
    constructor(start = 0, step = 1) {
        this.start = start;
        this.step  = step;
    }
    *[Symbol.iterator]() {
        let v = this.start;
        while (true) { yield v; v += this.step; }
    }
}

log([...take(counter(1), 3)], [...take(fibonacci(), 8)], [...flatten([1, [2, [3, [4]]]])]);
log([...genExpr(5)], [...take(new InfiniteRange(10, 5), 3)]);

// Leaving a for-of early calls return(), which runs the generator's finally.
var cleaned = false;

function* guarded() {
    try {
        yield 1;
        yield 2;
    } finally {
        cleaned = true;
    }
}

for (const v of guarded()) {
    if (v === 1) break;
}

log(cleaned);

var it = counter(0, 1);
log(it.return(7), it.next());
