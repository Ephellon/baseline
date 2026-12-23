// Corpus §25: features combined.

// Arrow + destructuring + default + rest + spread
const buildUrl = ({ host = "localhost", port = 80, ...query } = {}) => {
    const qs = Object.entries(query).map(([k, v]) => `${k}=${v}`).join("&");
    return `http://${host}:${port}${qs ? "?" + qs : ""}`;
};

log(buildUrl(), buildUrl({ host: "h", a: 1, b: 2 }));

// Class + generator + for-of + spread
class NumberRange {
    constructor(lo, hi, step = 1) {
        this.lo   = lo;
        this.hi   = hi;
        this.step = step;
    }
    *[Symbol.iterator]() {
        for (let i = this.lo; i <= this.hi; i += this.step) yield i;
    }
    toArray() { return [...this]; }
    map(fn)   { return this.toArray().map(fn); }
}

log(new NumberRange(2, 10, 2).toArray(), new NumberRange(1, 3).map(x => x * 10));

// Optional chain + nullish + template
function userLabel(user) {
    const name = user?.profile?.displayName ?? user?.name ?? "Anonymous";
    const role = user?.role?.toUpperCase?.() ?? "GUEST";
    return `[${role}] ${name}`;
}

log(userLabel(), userLabel({ name: "n", role: "admin" }), userLabel({ profile: { displayName: "D" } }));

// Destructuring + computed keys + for-of + generators
function* objectEntries(obj) {
    for (const k of Object.keys(obj)) yield [k, obj[k]];
}

function remapObject(obj, keyMap) {
    const out = {};
    for (const [from, to] of objectEntries(keyMap)) {
        out[to] = obj[from];
    }
    return { ...obj, ...out };
}

log(remapObject({ a: 1, b: 2 }, { a: "x" }));

// Class + private + spread + optional chain
class EventEmitter {
    #listeners = {};

    on(event, fn) {
        this.#listeners[event] = [
            ...(this.#listeners[event] ?? []),
            fn
        ];
        return this;
    }

    emit(event, ...args) {
        this.#listeners[event]?.forEach(fn => fn(...args));
        return this;
    }

    off(event, fn) {
        this.#listeners[event] = (this.#listeners[event]?.filter(l => l !== fn)) ?? [];
        return this;
    }
}

const handler = (x) => log("got", x);
new EventEmitter().on("e", handler).emit("e", 1).off("e", handler).emit("e", 2).emit("none", 3);

// Generator + yield* + destructuring + spread
function* zip(...iterables) {
    const iters = iterables.map(it => it[Symbol.iterator]());
    while (true) {
        const nexts = iters.map(it => it.next());
        if (nexts.some(n => n.done)) break;
        yield nexts.map(n => n.value);
    }
}

log([...zip([1, 2, 3], ["a", "b", "c"])]);
