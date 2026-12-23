// Classes: static blocks, private methods and accessors, static private
// members, brand checks, super property access, new.target, the order fields
// initialize in, and the errors for misused constructors.
const events = [];

class Base {
    static count = 0;
    static #secret = "base secret";

    static {
        events.push("Base static block");
        Base.count++;
    }

    id = (events.push("Base field"), ++Base.count);

    constructor() {
        events.push("Base constructor, new.target is " + (new.target === Base ? "Base" : "a subclass"));
    }

    static reveal() {
        return Base.#secret;
    }

    greet() {
        return "base greet";
    }

    get label() {
        return "base label";
    }
}

class Derived extends Base {
    #hidden = "hidden";
    tag = this.#describe();

    static {
        events.push("Derived static block");
    }

    constructor() {
        events.push("Derived before super");
        super();
        events.push("Derived after super, tag " + this.tag);
    }

    #describe() {
        return "described " + this.#hidden;
    }

    get #twice() {
        return this.#hidden + this.#hidden;
    }

    set #twice(value) {
        this.#hidden = value;
    }

    greet() {
        return "derived + " + super.greet();
    }

    get label() {
        return "derived over " + super.label;
    }

    twice(value) {
        if(value !== undefined)
            this.#twice = value;

        return this.#twice;
    }

    static isDerived(object) {
        return #hidden in object;
    }
}

const d = new Derived();

log(events);
log(d.greet(), d.label, d.id);
log(d.twice(), d.twice("x"));
log(Derived.isDerived(d), Derived.isDerived(new Base()), Derived.isDerived({}));
log(Base.reveal(), d instanceof Derived, d instanceof Base);

// A class expression's own name is visible only inside it.
const Named = class Inner {
    static who() {
        return typeof Inner;
    }
};

log(Named.who(), typeof Inner);

// Computed keys for static methods, methods and accessors.
const key = "dyn";

class Computed {
    static [key + "Static"]() {
        return "static " + key;
    }

    [key]() {
        return "method " + key;
    }

    get [key + "Getter"]() {
        return "getter " + key;
    }
}

log(Computed.dynStatic(), new Computed().dyn(), new Computed().dynGetter);

// Methods are not enumerable; fields are.
const keys = [];

for(const name in new Derived())
    keys.push(name);

log(keys.sort());

// Misused constructors.
try {
    Base();
} catch(error) {
    log("call without new", error.name);
}

class Twice extends Base {
    constructor() {
        super();

        try {
            super();
        } catch(error) {
            log("super twice", error.name);
        }
    }
}

new Twice();

class Early extends Base {
    constructor() {
        try {
            this.x = 1;
        } catch(error) {
            log("this before super", error.name);
        }

        super();
    }
}

new Early();

class NoSuper extends Base {
    constructor() {
        // Returning without calling super() leaves `this` unbound.
    }
}

try {
    new NoSuper();
} catch(error) {
    log("no super", error.name);
}

try {
    new Derived().twice.call({});
} catch(error) {
    log("foreign brand", error.name);
}
