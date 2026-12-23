// Corpus §12: default parameters.
function greet(name, greeting = "Hello") {
    return `${greeting}, ${name}!`;
}

function makeRange(start = 0, end = 10, step = 1) {
    const out = [];
    for (let i = start; i < end; i += step) out.push(i);
    return out;
}

function withExpr(x, y = x * 2, z = x + y) {
    return z;
}

log(greet("World"), greet("World", "Hi"), greet("World", undefined), greet("World", null));
log(makeRange(), makeRange(2, 8, 2), withExpr(3), withExpr(3, 1));

// .length counts parameters before the first default.
function lengthOf(a, b = 1, c) {}
log(lengthOf.length);
