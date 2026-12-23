// Generators: yield* passes each request to the inner iterator, return() and
// throw() run finally and catch blocks, and loops and patterns close the
// iterators they leave early.
function* inner() {
    try {
        const a = yield "inner 1";

        log("inner got", a);
        yield "inner 2";

        return "inner done";
    } finally {
        log("inner finally");
    }
}

function* outer() {
    const result = yield* inner();

    log("outer got", result);
    yield "outer";
}

const g = outer();

log(g.next().value);
log(g.next("sent").value);
log(g.next().value);
log(g.next().done);

const early = outer();

early.next();
log(early.return("stop").value);
log(early.next().done);

function* guarded() {
    try {
        yield 1;
        yield 2;
    } catch(error) {
        log("caught", error);
        yield 3;
    }
}

const t = guarded();

t.next();
log(t.throw("boom").value);
log(t.next().done);

const fresh = guarded();

log(fresh.return("unstarted").value, fresh.next().done);

// A custom iterable that counts how often it is closed.
function tracked(count) {
    const record = { closed: 0 };

    record.iterable = {
        [Symbol.iterator]() {
            let index = 0;

            return {
                next() {
                    return { value: index, done: index++ >= count };
                },
                return() {
                    record.closed++;

                    return { done: true };
                }
            };
        }
    };

    return record;
}

const loop = tracked(5);

for(const value of loop.iterable)
    if(value === 2)
        break;

log("loop closed", loop.closed);

const pattern = tracked(5);
const [first, second] = pattern.iterable;

log(first, second, "pattern closed", pattern.closed);

const exhausted = tracked(2);
const [x, y, z] = exhausted.iterable;

log(x, y, z, "exhausted closed", exhausted.closed);

const thrown = tracked(5);

try {
    for(const value of thrown.iterable)
        throw new RangeError("stop at " + value);
} catch(error) {
    log(error.name, "thrown closed", thrown.closed);
}

const delegated = tracked(5);

function* through() {
    yield* delegated.iterable;
}

for(const value of through())
    if(value === 1)
        break;

log("delegated closed", delegated.closed);

function* range(n) {
    for(let i = 0; i < n; i++)
        yield i;
}

log([...range(4)]);
log(Math.max(...range(5)));

const [head, ...tail] = range(4);

log(head, tail);
