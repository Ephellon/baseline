// Corpus §17: exponentiation.
log(2 ** 10, 9 ** 0.5, 2 ** 3 ** 2, (-2) ** 2);

let exp1 = 3; exp1 **= 3;
let exp2 = 4; exp2 **= 0.5;
log(exp1, exp2);

function hypotenuse({ x = 0, y = 0 } = {}) {
    return ((x ** 2) + (y ** 2)) ** 0.5;
}

log(hypotenuse({ x: 3, y: 4 }), hypotenuse());
