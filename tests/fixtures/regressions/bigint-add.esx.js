// `+` with a BigInt operand: JScript's own `+` dropped the TypeError the
// BigInt's conversion threw and gave undefined (CONTRACT.md D5, R-PRIM-2).
// A negative BigInt literal (`-5n`) threw (R-BIGINT-1). Also ++ and -- on a
// private or super target holding a string, which joined "1" to it instead
// of adding (R-UPDATE-1).
function attempt(label, run) {
    try {
        log(label, run());
    } catch(error) {
        log(label, error instanceof TypeError ? 'TypeError' : 'other: ' + error);
    }
}

const big = 10n;
const negative = BigInt(-5);

function plus(a, b) {
    return a + b;
}

attempt('string + literal', () => 'total ' + 10n);
attempt('literal + string', () => 10n + ' items');
attempt('string + binding', () => 'n=' + big);
attempt('parameters', () => plus('p', negative));
attempt('parameters, BigInt first', () => plus(1n, 'x'));
attempt('BigInt + Number', () => plus(1n, 2));
attempt('Number + BigInt', () => plus(2, 1n));
attempt('binding + Number', () => big + 1);
attempt('null + BigInt', () => plus(null, 1n));
attempt('template', () => `${big}!`);
attempt('negative literal', () => String(-5n));
attempt('negative zero literal', () => String(-0n));
attempt('negative literal, joined', () => 'at ' + -12n);
attempt('negative literal equals BigInt()', () => -5n === negative);
attempt('array of BigInts', () => [1n, 2n] + '');

attempt('+= on a binding', () => {
    let text = 'sum ';

    text += big;

    return text;
});

attempt('+= on a member', () => {
    const box = { s: 'a' };

    box.s += 2n;

    return box.s;
});

attempt('+= BigInt with a Number', () => {
    let n = 3n;

    n += 1;

    return String(n);
});

attempt('toPrimitive string + BigInt', () => plus({ [Symbol.toPrimitive]() { return 'o'; } }, 3n));
attempt('toPrimitive number + BigInt', () => plus({ [Symbol.toPrimitive]() { return 4; } }, 3n));
attempt('string + Symbol', () => plus('s', Symbol('k')));
attempt('Number + Number', () => plus(2, 3));
attempt('string + Number', () => plus('2', 3));

class Counter {
    #count = '5';

    prefix() {
        return ++this.#count;
    }

    postfix() {
        const old = this.#count--;

        return [old, this.#count].join(' ');
    }
}

const counter = new Counter();

attempt('++ on a private string', () => counter.prefix());
attempt('-- on a private number', () => counter.postfix());

class Base {
    get value() {
        return this.stored;
    }

    set value(next) {
        this.stored = next;
    }
}

class Derived extends Base {
    bump() {
        this.stored = '7';

        const old = super.value++;

        return [typeof old, old, this.stored].join(' ');
    }
}

attempt('++ on a super string', () => new Derived().bump());
