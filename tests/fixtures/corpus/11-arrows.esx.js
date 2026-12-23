// Corpus §11: arrow functions, lexical this and arguments.
const arrowAdd     = (a, b) => a + b;
const arrowSquare  = x => x * x;
const arrowConst   = () => 99;
const arrowBlock   = (x) => { const r = x * 2; return r + 1; };
const arrowImplObj = () => ({ wrapped: true });

log(arrowAdd(1, 2), arrowSquare(4), arrowConst(), arrowBlock(5), arrowImplObj());

function Timer() {
    this.ticks = 0;
    this.tick  = () => { this.ticks++; };
}

var timer = new Timer();
var tick  = timer.tick;

tick();
tick();
log(timer.ticks);

const compose       = f => g => x => f(g(x));
const double        = x => x * 2;
const inc           = x => x + 1;
const doubleThenInc = compose(inc)(double);

log(doubleThenInc(5));

function outer() {
    return (() => arguments[0])();
}

log(outer("arg"));

try {
    new arrowConst();
} catch(e) {
    log(e);
}
