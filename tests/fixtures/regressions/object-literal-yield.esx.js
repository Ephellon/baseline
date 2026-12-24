// An await or yield in an object literal after its first property: the
// state-machine pass stored each earlier property whole, and the printer met an
// ObjectProperty in a temp's assignment (an internal error). The operands are
// the values, in order (§13.2.5.5), so a value before the await is evaluated
// before it, and one after it after.

const seen = [];
const note = (value) => (seen.push(value), value);
const later = (value) => Promise.resolve(value);

async function plain() {
    const b = 2;
    const first  = { a: 1, b: await later(2) };
    const second = { b, a: await later(3) };
    const order  = { x: note('x'), y: await later(note('y')), z: note('z') };

    log(first.a, first.b, second.b, second.a, Object.keys(order).join(), seen.join());
}

async function nested() {
    const inner = { c: 1, d: { e: 2, f: await later(3), g: 4 }, h: await later(5) };

    log(inner.c, inner.d.e, inner.d.f, inner.d.g, inner.h, Object.keys(inner.d).join());
}

// Objects the lowering builds step by step (computed keys, spread, accessors) keep
// their order across an await too: the spread reads its source before the await.
async function built() {
    const source = { get p() { note('read p'); return 'p'; } };
    const key = 'k';

    seen.length = 0;

    const value = { [note(key)]: 1, ...source, q: await later(note('q')), get r() { return 'r'; } };

    log(value.k, value.p, value.q, value.r, seen.join());
}

function* generator() {
    return { a: 1, b: yield 'first', c: yield 'second', d: 4 };
}

async function main() {
    await plain();
    await nested();
    await built();

    const it = generator();

    log(it.next().value, it.next('B').value);

    const done = it.next('C');

    log(done.done, done.value.a, done.value.b, done.value.c, done.value.d);
}

main();
