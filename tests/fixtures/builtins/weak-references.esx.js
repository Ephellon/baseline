// WeakRef and FinalizationRegistry (§26.1, §26.2). Nothing is collected during
// the run, so deref() keeps returning its target and no cleanup callback runs.

const target = { id: 1 };
const ref = new WeakRef(target);
log(ref.deref() === target, ref.deref().id, Object.prototype.toString.call(ref), typeof WeakRef.prototype.deref);

const symbolRef = new WeakRef(Symbol('local'));
log(typeof symbolRef.deref());

const errors = [];

for(const action of [() => new WeakRef(1), () => new WeakRef(null), () => new WeakRef(Symbol.for('registered')), () => WeakRef({}), () => WeakRef.prototype.deref.call({})])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

let cleaned = 0;
const registry = new FinalizationRegistry(() => ++cleaned);
const token = {};
log(registry.register(target, 'held', token), registry.register({}, 'other'), registry.register({}, 'with token', token));
log(registry.unregister(token), registry.unregister(token), registry.unregister({}));
log(Object.prototype.toString.call(registry), cleaned);

errors.length = 0;

for(const action of [() => new FinalizationRegistry(5), () => FinalizationRegistry(() => {}), () => registry.register(1, 'x'), () => registry.register(target, target), () => registry.register({}, 1, 'token'), () => registry.unregister(5), () => registry.unregister(Symbol.for('r')), () => FinalizationRegistry.prototype.register.call(ref, {})])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

// A Symbol that Symbol.for did not register can be a token or a weak key.
const localSymbol = Symbol('token');
registry.register({}, 'by symbol', localSymbol);
log(registry.unregister(localSymbol));

const weak = new WeakMap();
weak.set(localSymbol, 'symbol key');
log(weak.get(localSymbol));

try {
    weak.set(Symbol.for('shared'), 1);
} catch(error) {
    log('registered symbol', error.constructor.name);
}

// Names of the runtime's built-ins.
log(WeakRef.name, FinalizationRegistry.name, Map.name, [].map.name, Iterator.prototype.toArray.name, [][Symbol.iterator].name, new Set().keys === new Set().values, Set.prototype.keys.name);
