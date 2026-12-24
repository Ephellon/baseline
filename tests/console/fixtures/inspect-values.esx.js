// @module
// The inspector on primitives, objects, cycles, depth and length limits, accessors,
// keys that need quotes, symbol keys and pretty layout.
import { inspect } from '../../../console/inspect.esx.js';

log(inspect('top-level string'));
log(inspect(['a "quoted"\n\ttab\x1B[31m', 'a string longer than twenty-five characters']));
log(inspect([0, -0, 1.5, NaN, -Infinity, 12345678901234567890n, true, null, undefined]));
log(inspect([Symbol('desc'), Symbol(), Symbol.iterator]));
log(inspect({ b: 2, a: 1, 'needs quotes': 3, $ok: 4, [Symbol('s')]: 5 }));
log(inspect({}), inspect([]), inspect(new Map()), inspect(new Set()));
log(inspect(Object.defineProperty({ shown: 1 }, Symbol('hidden'), { value: 2, enumerable: false })));
log(inspect(Object.defineProperty({ shown: 1 }, Symbol('hidden'), { value: 2, enumerable: false }), { showHidden: true }));

class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }
}

log(inspect(new Point(1, 2)));
log(inspect({ point: new Point(3, 4), list: [new Point(5, 6)] }));
log(inspect(Object.create(null)));

const cyclic = { name: 'root' };

cyclic.self = cyclic;
cyclic.child = { parent: cyclic };
log(inspect(cyclic));

const shared = { s: 1 };

log(inspect({ first: shared, second: shared }));
log(inspect({ a: { b: { c: { d: { e: 1 } } } } }));
log(inspect({ a: { b: { c: { d: { e: 1 } } } } }, { depth: 0 }));
log(inspect({ a: { b: { c: { d: { e: 1 } } } } }, { depth: null }));
log(inspect({ k0: 0, k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7, k8: 8, k9: 9, k10: 10, k11: 11 }));
log(inspect({ get only() { return 1; }, set only2(v) {}, get both() { return 2; }, set both(v) {} }));
log(inspect({ b: 1, a: 1 }, { sorted: false }));
log(inspect({ a: 1, b: [1, 2], c: { d: 'x' } }, { pretty: true }).split('\n').join(' | '));
log(inspect([new Number(3), new String('ab'), new Boolean(false), Object(Symbol('w')), Object(5n)]));
