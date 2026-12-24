// Symbol.toPrimitive (§7.1.1): each converting operator calls an object's
// method with its hint, after evaluating both operands; == converts only an
// object beside a primitive; a method that returns an object throws.

const hints = [];

function tracked(name, number, string) {
    return {
        [Symbol.toPrimitive](hint) {
            hints.push(name + ':' + hint);

            return hint === 'number' ? number : hint === 'string' ? string : name;
        }
    };
}

const a = tracked('a', 6, 'A')
    , b = tracked('b', 2, 'B');

log(a - b, a * b, a / b, a % b, a ** b, a & b, a | b, a ^ b, a << b, a >> b, a >>> b);
log(a + b, a + 1, 1 + a, `${a}`, String(a), Number(a), +a, -a, ~a);
log(a < b, a > b, a <= b, a >= b, a == 'a', a != 'a', a == a, a == b, null == a, a === a);
log(hints.join(' '));

// Both operands are evaluated before either converts (§13.15.3).
const order = [];

function convertible(name) {
    return { [Symbol.toPrimitive]() { order.push('convert ' + name); return 1; } };
}

function value(name, result) {
    order.push('evaluate ' + name);

    return result;
}

value('x', convertible('x')) - value('y', convertible('y'));
value('p', convertible('p')) + value('q', 2);
value('m', 3) < value('n', convertible('n'));
log(order.join(', '));

// Compound assignment and update expressions.
let joined = tracked('c', 10, 'C')
    , lessened = tracked('n', 10, 'N')
    , counted = tracked('u', 5, 'U');

joined += 1;
lessened -= 1;
counted++;

const holder = { v: tracked('v', 7, 'V'), w: tracked('w', 3, 'W') };

holder.v++;
holder.w *= 2;
log(joined, lessened, counted, typeof counted, holder.v, holder.w);

// Inherited from a class, and through a getter.
class Money {
    constructor(cents) {
        this.cents = cents;
    }

    [Symbol.toPrimitive](hint) {
        return hint === 'string' ? '$' + this.cents / 100 : this.cents / 100;
    }
}

const money = new Money(250)
    , computed = { get [Symbol.toPrimitive]() { return () => 99; } };

log(money * 2, `${money}`, money + 1, money > 2, computed - 0);

// A variable that is later given an object is checked too; one that only
// ever holds numbers converts natively.
let flip = 1;

flip = tracked('f', 5, 'F');

function digits() {
    let text = '';

    for(let index = 0; index < 3; index++)
        text += index;

    return text;
}

log(flip * 2, digits());

// Errors: a result that is an object, a method that is not callable, a
// Symbol operand. A null method falls back to valueOf.
const failures = [];

function attempt(run) {
    try {
        run();
        failures.push('no throw');
    } catch(error) {
        failures.push(error instanceof TypeError);
    }
}

attempt(() => ({ [Symbol.toPrimitive]() { return {}; } }) + 1);
attempt(() => ({ [Symbol.toPrimitive]: 5 }) * 1);
attempt(() => Symbol() + '');
attempt(() => Symbol() * 2);
attempt(() => `${Symbol()}`);
log(failures.join(), Symbol.iterator == Symbol.iterator, Symbol() == 'x', ({ [Symbol.toPrimitive]: null, valueOf() { return 4; } }) * 2);

// Date.prototype[Symbol.toPrimitive] (§21.4.4.45) and
// Symbol.prototype[Symbol.toPrimitive] (§20.4.3.5).
const date = new Date(0)
    , dateMethod = Date.prototype[Symbol.toPrimitive];

log(typeof (date + 1), date - 0, dateMethod.call(date, 'number'), typeof dateMethod.call(date, 'default'), dateMethod.name, dateMethod.length);
attempt(() => dateMethod.call(date, 'bogus'));
log(failures.pop(), Symbol.prototype[Symbol.toPrimitive].call(Symbol.iterator) === Symbol.iterator, typeof Symbol.toPrimitive, Symbol.toPrimitive.description);

// The constructors convert their arguments.
const defaulted = { [Symbol.toPrimitive](hint) { return hint === 'default' ? 1000 : 0; } };

log(Number(a), new Number(a) + 0, Number(BigInt(12)), Number(), new Date(defaulted).getTime(), new Date(tracked('y', 2, 'Y'), tracked('m', 3, 'M')).getMonth(), Symbol(tracked('s', 1, 'desc')).description);

// So do the runtime's built-ins that take strings and numbers. (JScript's
// own, such as charAt or Array.prototype.join, convert natively: D33.)
const dash = tracked('dash', 0, '-')
    , two  = tracked('two', 2, '2');

log('ab'.padStart(4, dash), new Int8Array([1, 2]).join(dash), 'a-b'.includes(dash), 'abc'.at(two), parseInt(two), String(BigInt(two)), Symbol.keyFor(Symbol.for(dash)), String.raw({ raw: ['x', 'y'] }, dash), Math.max(1, Number(two)));
