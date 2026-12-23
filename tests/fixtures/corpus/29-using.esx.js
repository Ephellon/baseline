// Explicit resource management: `using` disposes in reverse order when its block
// exits, normally or by a throw, and a disposal error suppresses the block's.
function resource(name, failOnDispose) {
    return {
        name,
        [Symbol.dispose]() {
            log("dispose", name);

            if(failOnDispose)
                throw new RangeError(name);
        }
    };
}

{
    using a = resource("a");
    using b = resource("b");
    log("body", a.name, b.name);
}

try {
    using c = resource("c");
    throw new TypeError("body failed");
} catch(e) {
    log("caught", e);
}

try {
    using d = resource("d", true);
    using e = resource("e");
    throw new TypeError("body failed");
} catch(err) {
    log("caught", err, err.error, err.suppressed);
}

function early() {
    using f = resource("f");

    return "returned";
}

log(early());

{
    using nothing = null;
    log("null is allowed");
}
