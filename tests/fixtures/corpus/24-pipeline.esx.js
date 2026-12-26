// Corpus §24: the Hack-style pipe operator (a TC39 proposal). No engine runs this
// syntax, so 24-pipeline.ref.js is the reference translation.
const pipe1 = 25 |> Math.min(%, 100);
const pipe2 = -5 |> Math.abs(%);
const pipe3 = "  hello  " |> %.trim() |> %.toUpperCase();
const pipe4 = [3, 1, 4, 1, 5]
    |> %.filter(v => v > 2)
    |> %.map(v => v ** 2)
    |> %.reduce((acc, v) => acc + v, 0);

const pipe5 = 16
    |> Math.sqrt(%)
    |> Math.floor(%)
    |> String(%);

log(pipe1, pipe2, pipe3, pipe4, pipe5);

// The head is evaluated once, before the body.
var order = [];
function f(x) { order.push(x); return x; }

const pipe6 = f(1) |> [%, f(2), %];
log(pipe6, order);

function normalize(v = 0, min = 0, max = 100) {
    return v
        |> Math.max(%, min)
        |> Math.min(%, max)
        |> (% - min) / (max - min) || 0;
}

log(normalize(50), normalize(150), normalize(-5));
