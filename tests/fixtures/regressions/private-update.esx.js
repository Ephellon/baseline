// ++, -- and compound assignment on a private field. Compiled code passed the
// object's temp to privSet before the read inside its value had set it, so every
// form failed: "Cannot write private member #count to an object whose class did
// not declare it". The object is now evaluated once, ahead of the read and the
// write, and before the right-hand side.

class Counter {
    #count = 0;
    #name = null;

    increment() {
        return ++this.#count;
    }

    decrementAfter() {
        return this.#count--;
    }

    add(amount) {
        return this.#count += amount;
    }

    label() {
        this.#name ??= "counter";
        this.#name += "!";

        return this.#name;
    }

    get value() {
        return this.#count;
    }

    static triple(other) {
        other.#count *= 3;

        return other.#count;
    }
}

const counter = new Counter();

log(counter.increment(), counter.increment(), counter.decrementAfter(), counter.value);
log(counter.add(10), Counter.triple(counter), counter.label(), counter.label());

// The object is evaluated before the right-hand side, once.
const seen = [];

class Ordered {
    #n = 1;

    static bump(source) {
        (seen.push('object'), source).#n += (seen.push('value'), 1);

        return source.#n;
    }
}

log(Ordered.bump(new Ordered()), seen.join());
