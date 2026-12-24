// Atomics with the one agent there is: each read-modify-write on every integer
// type, wrapping as the raw bytes do; compareExchange, load, store and its
// returned value; isLockFree; wait, which cannot suspend the only agent;
// waitAsync woken by notify or by its timeout; pause; and the type checks.
// (Node's main thread can block, so its Atomics.wait answers "not-equal"
// where this runtime throws before comparing; that case is left out.)

const kinds = [Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array];

for(const Kind of kinds) {
    const array = new Kind(2);

    array[0] = 100;
    log(Kind.name, Atomics.add(array, 0, 200), array[0], Atomics.sub(array, 0, 1000), array[0], Atomics.and(array, 0, 0x3C), Atomics.or(array, 0, 0x101), Atomics.xor(array, 0, -1), array[0], Atomics.exchange(array, 1, 2 ** 33 + 7), array[1]);
}

const big = new BigInt64Array(1)
    , unsignedBig = new BigUint64Array(big.buffer);

log(String(Atomics.add(big, 0, BigInt('9223372036854775807'))), String(Atomics.add(big, 0, BigInt(1))), String(big[0]), String(unsignedBig[0]), String(Atomics.sub(unsignedBig, 0, BigInt('9223372036854775809'))), String(Atomics.xor(unsignedBig, 0, BigInt(-1))), String(big[0]));

const ints = new Int32Array(4);

log(Atomics.store(ints, 0, 3.9), Object.is(Atomics.store(ints, 1, -0), 0), Atomics.store(ints, 2, 2 ** 32 + 1), ints[2], Atomics.load(ints, 0), String(Atomics.store(big, 0, BigInt(5))));
log(Atomics.compareExchange(ints, 0, 3, 30), ints[0], Atomics.compareExchange(ints, 0, 3, 99), ints[0], Atomics.compareExchange(new Uint8Array([255]), 0, -1, 7), String(Atomics.compareExchange(big, 0, BigInt(5), BigInt(-5))), String(big[0]));
log(Atomics.isLockFree(1), Atomics.isLockFree(2), Atomics.isLockFree(3), Atomics.isLockFree(4), Atomics.isLockFree(8), Atomics.isLockFree(16), Atomics.pause(), Atomics.pause(5), Object.prototype.toString.call(Atomics));

// notify on memory that is not shared wakes no one.
log(Atomics.notify(ints, 0), Atomics.notify(ints, 0, 5));

const shared = new Int32Array(new SharedArrayBuffer(8));

log(JSON.stringify(Atomics.waitAsync(shared, 0, 1)), JSON.stringify(Atomics.waitAsync(shared, 0, 0, 0)));

const woken = Atomics.waitAsync(shared, 0, 0)
    , alsoWoken = Atomics.waitAsync(shared, 0, 0)
    , other = Atomics.waitAsync(shared, 1, 0)
    , timed = Atomics.waitAsync(shared, 1, 0, 5);

log(woken.async, typeof woken.value.then, Atomics.notify(shared, 0, 1), Atomics.notify(shared, 0), Atomics.notify(shared, 0));

// A waitAsync timeout does not keep Node's event loop alive; this interval
// does, until the last waiter settles. Each result is logged after the one
// before it, since Node settles notified waiters in tasks of their own, whose
// order beside its timers depends on the machine's load.
const alive = setInterval(() => {}, 5);

woken.value
    .then((value) => {
        log('first', value);
        return alsoWoken.value;
    })
    .then((value) => {
        log('second', value);
        return timed.value;
    })
    .then((value) => {
        log('timed', value);
        log('other still waiting', Atomics.notify(shared, 1));
        return other.value;
    })
    .then((value) => {
        log('other', value);
        clearInterval(alive);
    });

const errors = [];

for(const action of [
    () => Atomics.add(new Float64Array(1), 0, 1)
    , () => Atomics.add(new Uint8ClampedArray(1), 0, 1)
    , () => Atomics.load(ints, 4)
    , () => Atomics.store(ints, -1, 0)
    , () => Atomics.add({}, 0, 1)
    , () => Atomics.add(big, 0, 1)
    , () => Atomics.wait(ints, 0, 0)
    , () => Atomics.wait(new Int16Array(new SharedArrayBuffer(2)), 0, 0)
    , () => Atomics.waitAsync(ints, 0, 0)
    , () => Atomics.notify(new Uint8Array(1), 0)
    , () => Atomics.pause(1.5)
    , () => Atomics.pause('1')
])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
