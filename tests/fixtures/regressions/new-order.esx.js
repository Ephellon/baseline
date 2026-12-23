// `new` evaluates its callee, then its arguments, and only then checks that the
// callee is a constructor (§13.3.5.1.1); spread arguments reach native
// constructors intact.
const order = [];

function note(label, value) {
    order.push(label);

    return value;
}

const arrow = () => {};

try {
    new (note("callee", arrow))(note("argument", 1));
} catch(error) {
    order.push(error.name);
}

try {
    new (note("callee", arrow))(...[note("spread", 1)]);
} catch(error) {
    order.push(error.name);
}

try {
    new (note("callee", 5))(note("argument", 2));
} catch(error) {
    order.push(error.name);
}

log(order);

function Point(x, y) {
    this.sum = x + y;
}

log(new Point(1, 2).sum, new Point(...[3, 4]).sum);
log(new Date(2020, 0, 2).getDate(), new Date(...[2021, 5, 7]).getMonth());
