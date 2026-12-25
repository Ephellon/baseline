// Stress: an inventory built from classes, using the corners of class syntax.
// A mixin as the extends expression, an abstract base that checks new.target,
// static blocks and static private fields, #x in obj brand checks, computed
// method names from strings and Symbols, a field that shadows an inherited
// getter, this in static initializers, super in object literal methods with
// __proto__, Symbol.hasInstance, Symbol.toStringTag and Symbol.toPrimitive.
const RESTOCK = 're' + 'stock';
const audit = Symbol('audit');

const Tracked = (Base) => class Tracking extends Base {
    static #made = 0;

    static {
        this.registry = [];
    }

    constructor(...args) {
        super(...args);
        Tracking.#made++;
        this.constructor.registry.push(this.sku);
    }

    static get made() {
        return Tracking.#made;
    }

    // A static private field belongs to this class alone, not to its subclasses.
    static madeOf(cls) {
        return cls.#made;
    }
};

class Item {
    #stock = 0;
    label = `item:${this.constructor.name}`;

    constructor(sku, price) {
        if(new.target === Item)
            throw new TypeError('Item is abstract');

        this.sku = sku;
        this.price = price;
    }

    get kind() {
        return 'item';
    }

    [RESTOCK](n) {
        return this.#stock += n, this;
    }

    [audit]() {
        return `${this.sku}=${this.#stock}`;
    }

    static isItem(value) {
        return #stock in value;
    }

    [Symbol.toPrimitive](hint) {
        return hint === 'number' ? this.price * this.#stock : hint === 'string' ? `[${this.sku}]` : this.sku;
    }

    get [Symbol.toStringTag]() {
        return 'Item:' + this.kind;
    }
}

class Tool extends Tracked(Item) {
    kind = 'tool'; // a field: shadows the getter for this instance only

    static defaultPrice = this.name.length * 10;

    constructor(sku, price = Tool.defaultPrice) {
        super(sku, price);
    }
}

class Food extends Tracked(Item) {
    static #shelf = 3;

    get kind() {
        return 'food/' + super.kind;
    }

    static [Symbol.hasInstance](value) {
        return typeof value === 'object' && value !== null && /^F-/.test(value.sku);
    }

    static get shelf() {
        return Food.#shelf;
    }
}

const hammer = new Tool('T-1')[RESTOCK](4);
const saw = new Tool('T-2', 35)[RESTOCK](1)[RESTOCK](1);
const apple = new Food('F-1', 0.5)[RESTOCK](40);

log('kinds', hammer.kind, Item.prototype.hasOwnProperty('kind'), hammer.hasOwnProperty('kind'), apple.kind, hammer.label, apple.label);
log('made', Tool.made, Food.made, Tool.madeOf(Object.getPrototypeOf(Tool)));

try {
    Tool.madeOf(Tool);
} catch(error) {
    log('subclass private', error.name);
}
log('audit', hammer[audit](), saw[audit](), apple[audit]());
log('brands', Item.isItem(hammer), Item.isItem({ sku: 'T-1' }), Item.isItem(Object.create(Tool.prototype)));
log('registry', Tool.registry.join(), Food.registry.join(), Tool.registry === Food.registry, Tool.defaultPrice, Food.shelf);
log('hasInstance', apple instanceof Food, { sku: 'F-9' } instanceof Food, hammer instanceof Food, hammer instanceof Item);
log('primitive', +hammer, `${saw}`, apple + '', hammer < saw, Object.prototype.toString.call(apple), String(hammer));

try {
    new Item('X', 1);
} catch(error) {
    log('abstract', error.name, error.message);
}

const Named = class Inner {
    who() {
        return Inner.name + '/' + typeof Inner;
    }
};

log('class names', Named.name, new Named().who(), typeof Inner, (class {}).name, Tracked(Object).name);

// super in an object literal method, through __proto__.
const base = { describe() { return 'base(' + this.id + ')'; } };
const special = {
    __proto__: base,
    id: 7,
    describe() {
        return 'special:' + super.describe();
    },
    ['__proto__']: 'just a key',
};

log('literal super', special.describe(), Object.getPrototypeOf(special) === base, special.__proto__ === base, Object.keys(special).join());

// Accessors and fields named like keywords, and a method named constructor as a string.
class Odd {
    static static() { return 'static'; }
    get get() { return 'get'; }
    set set(v) { this.value = v; }
    'constructor'() { /* INTENTIONALLY LEFT BLANK */ }
    static async = 'async';
    await = 'await';
}

const odd = new Odd();

odd.set = 'set';
log('keyword names', Odd.static(), odd.get, odd.value, Odd.async, odd.await);
