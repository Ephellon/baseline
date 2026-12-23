// Async iteration: async generators, for await (over async and sync sources),
// yield* inside an async generator, return() on a suspended one, and leaving
// a for await early.
async function* countdown(n) {
    try {
        while(n > 0) {
            await null;
            yield n--;
        }
    } finally {
        log("countdown finally");
    }
}

async function* relay() {
    const result = yield* countdown(2);

    log("relay result", result);
    yield "relay end";
}

async function main() {
    const seen = [];

    for await (const value of countdown(3))
        seen.push(value);

    log("for await", seen);

    for await (const value of relay())
        log("relay", value);

    for await (const value of [Promise.resolve("a"), "b"])
        log("sync source", value);

    const it = countdown(5);

    log("first", (await it.next()).value);
    log("return", (await it.return("early")).value);
    log("after", (await it.next()).done);

    for await (const value of countdown(5))
        if(value === 4)
            break;

    log("broke out");

    try {
        for await (const value of countdown(2))
            throw new TypeError("inside " + value);
    } catch(error) {
        log("caught", error.name);
    }

    return "main result";
}

main().then((value) => log("main done", value));

// Job order: promise reactions, awaits and queueMicrotask interleave as the
// spec orders them.
const order = [];

Promise.resolve().then(() => order.push("p1")).then(() => order.push("p2"));

(async () => {
    order.push("a0");
    await null;
    order.push("a1");
    await null;
    order.push("a2");
})();

queueMicrotask(() => order.push("q"));
setTimeout(() => log("order", order), 0);
