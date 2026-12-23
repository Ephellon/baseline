// Reference for 24-pipeline.esx.js in standard JS: each pipe step stores its
// topic in a temporary, then evaluates the body with the topic substituted.
var t;

const pipe1 = (t = 25, Math.min(t, 100));
const pipe2 = (t = -5, Math.abs(t));
const pipe3 = (t = "  hello  ", t = t.trim(), t.toUpperCase());
const pipe4 = (t = [3, 1, 4, 1, 5], t = t.filter(v => v > 2), t = t.map(v => v ** 2), t.reduce((acc, v) => acc + v, 0));
const pipe5 = (t = 16, t = Math.sqrt(t), t = Math.floor(t), String(t));

log(pipe1, pipe2, pipe3, pipe4, pipe5);

var order = [];
function f(x) { order.push(x); return x; }

const pipe6 = (t = f(1), [t, f(2), t]);
log(pipe6, order);

function normalise(v = 0, min = 0, max = 100) {
    var u;

    return (u = v, u = Math.max(u, min), u = Math.min(u, max), (u - min) / (max - min) || 0);
}

log(normalise(50), normalise(150), normalise(-5));
