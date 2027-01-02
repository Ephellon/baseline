# Proposal: `synchronized`

**Status:** dropped (2027-01-01), with nothing in its place: the helper below does the useful part. These are notes. **Kind:** a keyword borrowed from Java, written down so the idea is not lost.

## Summary

Two ideas for one word borrowed from Java; neither is planned.

In Java, a program can do several things at once, each in a thread of its own, and a `synchronized` method runs for one thread at a time. JScript has one thread, so that meaning has nothing to guard, except where code waits: an `async` function pauses at every `await`, and two calls of it can take turns in the middle, each half done. Read that way, `synchronized` would make calls of a function wait their turn: one finishes before the next begins.

Read the other way the word suggests, it is about one object standing for another, as `Proxy` and `Reflect` do: everything done to it is done, in step, to something else.

## Motivation

- **Interleaved async calls.** Two calls of `async function save()` that each read a file, change it and write it back can lose one change: the second reads before the first writes. Today that needs a queue written by hand.
- **Objects kept in step.** A settings object that should always match a file, a registry key or another object is kept in step by hand, at every write.

## Examples

```javascript
// Each call starts when the one before it has settled.
synchronized async function save(record) {
    const all = await load();

    all.push(record);
    await store(all);
}

save(a);
save(b);    // waits for save(a), so neither change is lost

// Everything done to `view` is done to `settings`: it reads like a Proxy whose
// handler is Reflect.
const synchronized view = settings;
```

## Vanilla equivalent

Calls that wait their turn, for any function that returns a promise:

```javascript
function synchronize(fn) {
    let last = Promise.resolve();

    return function(...args) {
        const run = last.then(() => fn.apply(this, args));

        last = run.catch(() => { /* INTENTIONALLY LEFT BLANK */ });

        return run;
    };
}

const save = synchronize(async function save(record) {
    const all = await load();

    all.push(record);
    await store(all);
});
```

An object that stands for another, which is what a `Proxy` with `Reflect` as its handler is:

```javascript
const view = new Proxy(settings, {
    get: (target, key) => Reflect.get(target, key),
    set: (target, key, value) => Reflect.set(target, key, value),
    deleteProperty: (target, key) => Reflect.deleteProperty(target, key),
});
```

## Restrictions

If it were built:

- only on `async` functions and methods, since a synchronous one cannot be interleaved;
- `synchronized` before everything else (`synchronized async function`), on the same line, as `native` is in [`native` functions](native.md), since `synchronized` is an ordinary name in ESX and in JScript.

## Known issues

- **Deadlock.** A synchronized function that awaits a call of itself, directly or through others, waits forever: the inner call queues behind the outer one.
- **One failure, and the queue.** A rejected call must not stop the calls after it (the `catch` above), but its caller still has to see the rejection.
- **Two meanings.** Readers coming from Java will expect mutual exclusion, and readers who think of `Proxy` will expect forwarding. A keyword with two plausible meanings is a reason not to use it.
- **Proxy cost.** Under baseline, every access to a proxy goes through the runtime (`docs/CONTRACT.md` D34), so the second meaning would slow every read and write of the object.
- **Nothing to synchronize with.** JScript runs one thread (baseline's `Atomics` has one agent, `docs/CONTRACT.md` §6), so the Java meaning has nothing more to give.

## Open questions

None until there is a reason to build it: the helper above does the useful part without syntax.

## History

- **2027-01-01:** dropped (the user: "`synchronized`"), with no replacement.
