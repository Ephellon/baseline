// The catch operator, `expression catch fallback` (GRAMMAR.md §6.7). 41-catch-expressions.ref.js is the reference.
function fails(message) {
    throw new Error(message);
}

log(JSON.parse("{bad") catch "fallback", JSON.parse("[1, 2]") catch "unused");

// A chain tries each in turn. Only a throw fails: an Error that is not thrown is a value.
log(missingName catch fails("second") catch "third");
log((new Error("kept") catch "skipped").message);

// When every alternative throws, the last error goes on.
try {
    fails("first") catch fails("last");
} catch(error) {
    log("threw", error.message);
}

// Looser than ?? and ||, tighter than ? : and assignment.
const nothing = null;
let assigned = nothing ?? fails("nullish") catch "after ??";
log(assigned, fails("x") catch 0 ? "truthy" : "falsy", 0 || fails("y") catch "after ||");

// One alternative to a line.
const shell = fails("no shell")
    catch fails("no other shell")
    catch "plain";
log(shell);

// this, arguments and super are those of the code around it.
const counter = {
    count: 2,
    read() { return this.missing.deep catch this.count * 10; }
};
log(counter.read());

function firstArgument() {
    return arguments[0].nope.deeper catch arguments.length;
}

log(firstArgument({}, "b", "c"));

class Base {
    value() { return 1; }
}

class Derived extends Base {
    value() { return super.nope() catch super.value() + 1; }
}

log(new Derived().value(), (() => fails("arrow") catch "in an arrow")());

// An object literal as the fallback, and a throw expression in parentheses.
log(typeof (JSON.parse("{") catch {}), (throw new Error("thrown")) catch "caught throw");

// Inside a try statement, the operator catches first.
const order = [];

try {
    order.push(fails("inner") catch "operator");
    fails("outer");
} catch(error) {
    order.push("statement");
}

log(order.join());

// Alternatives that yield or wait.
function* ask() {
    const answer = (yield "question").trim() catch "no answer";

    return answer;
}

const asking = ask();
log(asking.next().value, asking.next(42).value);

async function load(ok) {
    return ok ? "loaded" : fails("offline");
}

async function tryLoad(ok) {
    return await load(ok) catch "cached";
}

tryLoad(false).then((value) => {
    log("async", value);

    return tryLoad(true);
}).then((value) => log("async", value));
