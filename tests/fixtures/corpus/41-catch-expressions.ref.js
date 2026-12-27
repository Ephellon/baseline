// Reference for 41-catch-expressions.esx.js in standard JS: each `a catch b` written out as a try
// statement in an arrow, which keeps this, arguments and super.
function fails(message) {
    throw new Error(message);
}

log((() => { try { return JSON.parse("{bad"); } catch { return "fallback"; } })(), (() => { try { return JSON.parse("[1, 2]"); } catch { return "unused"; } })());

log((() => { try { return missingName; } catch { try { return fails("second"); } catch { return "third"; } } })());
log((() => { try { return new Error("kept"); } catch { return "skipped"; } })().message);

try {
    (() => { try { return fails("first"); } catch { return fails("last"); } })();
} catch(error) {
    log("threw", error.message);
}

const nothing = null;
let assigned = (() => { try { return nothing ?? fails("nullish"); } catch { return "after ??"; } })();
log(assigned, (() => { try { return fails("x"); } catch { return 0; } })() ? "truthy" : "falsy", (() => { try { return 0 || fails("y"); } catch { return "after ||"; } })());

const shell = (() => { try { return fails("no shell"); } catch { try { return fails("no other shell"); } catch { return "plain"; } } })();
log(shell);

const counter = {
    count: 2,
    read() { return (() => { try { return this.missing.deep; } catch { return this.count * 10; } })(); }
};
log(counter.read());

function firstArgument() {
    return (() => { try { return arguments[0].nope.deeper; } catch { return arguments.length; } })();
}

log(firstArgument({}, "b", "c"));

class Base {
    value() { return 1; }
}

class Derived extends Base {
    value() { return (() => { try { return super.nope(); } catch { return super.value() + 1; } })(); }
}

log(new Derived().value(), (() => (() => { try { return fails("arrow"); } catch { return "in an arrow"; } })())());

log(typeof (() => { try { return JSON.parse("{"); } catch { return {}; } })(), (() => { try { throw new Error("thrown"); } catch { return "caught throw"; } })());

const order = [];

try {
    order.push((() => { try { return fails("inner"); } catch { return "operator"; } })());
    fails("outer");
} catch(error) {
    order.push("statement");
}

log(order.join());

function* ask() {
    let answer;

    try {
        answer = (yield "question").trim();
    } catch {
        answer = "no answer";
    }

    return answer;
}

const asking = ask();
log(asking.next().value, asking.next(42).value);

async function load(ok) {
    return ok ? "loaded" : fails("offline");
}

async function tryLoad(ok) {
    try {
        return await load(ok);
    } catch {
        return "cached";
    }
}

tryLoad(false).then((value) => {
    log("async", value);

    return tryLoad(true);
}).then((value) => log("async", value));
