// Reference for 39-decorators: each decorated class written out by hand, the
// way the proposal's desugaring describes, with helpers of its own (no
// baseline code). The decorators are applied in a first static block: static
// methods, getters, setters and auto-accessors, then non-static ones, then
// static fields, then non-static fields, then the class, each element's
// decorators last to first.

const events = [];
const note = (text) => events.push(text);

function describe(value, context) {
    note(context.kind + ' ' + String(context.name) + (context.static ? ' static' : '') + (context.private ? ' private' : '') + ' ' + typeof value);
}

function times(factor) {
    return function(value, context) {
        note('times' + factor + ' ' + context.name);

        if(context.kind === 'method')
            return function(...args) { return value.apply(this, args) * factor; };

        if(context.kind === 'field')
            return (initial) => initial * factor;
    };
}

function tag(value, context) {
    context.metadata.tags = (context.metadata.tags || []).concat(String(context.name));
    context.addInitializer(function() { note('init ' + String(context.name) + ' ' + (this === undefined ? 'none' : typeof this)); });
}

function bounded(value, context) {
    return {
        get() { return value.get.call(this) + 1; },
        set(next) { value.set.call(this, Math.min(next, 10)); },
        init(initial) { return initial * 3; }
    };
}

function sealed(Class, context) {
    note('class ' + context.name + ' ' + context.kind);
    context.addInitializer(function() { note('class ready ' + this.name); });

    return class Replaced extends Class {
        sealed = true;
    };
}

// The desugaring's helpers.
const run = (list, receiver, value) => {
    for(const fn of list)
        value = fn.call(receiver, value);

    return value;
};

const runAll = (list, receiver) => {
    for(const fn of list)
        fn.call(receiver);
};

function decorateElement(element, metadata) {
    let done = false
        , value = element.value;

    for(let index = element.decorators.length - 1; index >= 0; --index) {
        const context = {
            kind: element.kind, name: element.name, static: element.isStatic, private: element.isPrivate, access: element.access, metadata,
            addInitializer(fn) {
                if(done)
                    throw new TypeError('Cannot add initializers after decoration has completed');

                element.extra.push(fn);
            }
        };

        const result = element.decorators[index].call(undefined, element.kind === 'accessor' ? { get: value.get, set: value.set } : value, context);

        if(element.kind === 'accessor') {
            if(result === undefined)
                continue;

            if(result === null || typeof result !== 'object')
                throw new TypeError('An accessor decorator must return an object');

            for(const key of ['get', 'set', 'init'])
                if(result[key] !== undefined && typeof result[key] !== 'function')
                    throw new TypeError(key + ' must be a function');

            value = { get: result.get || value.get, set: result.set || value.set };

            if(result.init)
                element.initializers.unshift(result.init);
        } else if(result !== undefined) {
            if(typeof result !== 'function')
                throw new TypeError('A decorator must return a function');

            if(element.kind === 'field')
                element.initializers.unshift(result);
            else
                value = result;
        }
    }

    done = true;

    return value;
}

function decorateClass(Class, decorators, name, metadata, extra) {
    let done = false;

    for(let index = decorators.length - 1; index >= 0; --index) {
        const result = decorators[index].call(undefined, Class, {
            kind: 'class', name, metadata,
            addInitializer(fn) {
                if(done)
                    throw new TypeError('Cannot add initializers after decoration has completed');

                extra.push(fn);
            }
        });

        if(result !== undefined) {
            if(typeof result !== 'function')
                throw new TypeError('A class decorator must return a function');

            Class = result;
        }
    }

    done = true;
    Object.defineProperty(Class, Symbol.metadata, { value: metadata, writable: true, enumerable: true, configurable: true });

    return Class;
}

const publicAccess = (key, kinds) => {
    const access = { has: (object) => key in object };

    if(kinds.includes('get'))
        access.get = (object) => object[key];

    if(kinds.includes('set'))
        access.set = (object, value) => { object[key] = value; };

    return access;
};

let keyCount = 0;

const Widget = (() => {
    const classDecorators = [sealed, tag]
        , metadata = Object.create(null)
        , staticExtra = [], instanceExtra = [], classExtra = []
        , count = { initializers: [], extra: [] }, level = { initializers: [], extra: [] }, ready = { initializers: [], extra: [] }
        , hidden = { initializers: [], extra: [] }, counter = { initializers: [], extra: [] };
    let scaleDecorators, dynamicDecorators, dynamicKey, Self, Final;

    class Widget {
        static {
            const proto = this.prototype;
            const levelDescriptor = Object.getOwnPropertyDescriptor(proto, 'level');
            const labelDescriptor = Object.getOwnPropertyDescriptor(proto, 'label');

            // Static methods.
            this.create = decorateElement({ kind: 'method', name: 'create', isStatic: true, isPrivate: false, decorators: [tag], value: this.create, access: publicAccess('create', ['get']), extra: staticExtra, initializers: [] }, metadata);

            // Non-static methods, getters, setters and auto-accessors, in order.
            proto.scale = decorateElement({ kind: 'method', name: 'scale', isStatic: false, isPrivate: false, decorators: scaleDecorators, value: proto.scale, access: publicAccess('scale', ['get']), extra: instanceExtra, initializers: [] }, metadata);

            const levelValue = decorateElement({ kind: 'accessor', name: 'level', isStatic: false, isPrivate: false, decorators: [bounded], value: { get: levelDescriptor.get, set: levelDescriptor.set }, access: publicAccess('level', ['get', 'set']), extra: level.extra, initializers: level.initializers }, metadata);
            Object.defineProperty(proto, 'level', { get: levelValue.get, set: levelValue.set, configurable: true });

            const getter = decorateElement({ kind: 'getter', name: 'label', isStatic: false, isPrivate: false, decorators: [describe], value: labelDescriptor.get, access: publicAccess('label', ['get']), extra: instanceExtra, initializers: [] }, metadata);
            const setter = decorateElement({ kind: 'setter', name: 'label', isStatic: false, isPrivate: false, decorators: [describe], value: labelDescriptor.set, access: publicAccess('label', ['set']), extra: instanceExtra, initializers: [] }, metadata);
            Object.defineProperty(proto, 'label', { get: getter, set: setter, configurable: true });

            proto[dynamicKey] = decorateElement({ kind: 'method', name: dynamicKey, isStatic: false, isPrivate: false, decorators: dynamicDecorators, value: proto[dynamicKey], access: publicAccess(dynamicKey, ['get']), extra: instanceExtra, initializers: [] }, metadata);

            // Static fields, then non-static fields.
            decorateElement({ kind: 'field', name: '#counter', isStatic: true, isPrivate: true, decorators: [describe], value: undefined, access: {}, extra: counter.extra, initializers: counter.initializers }, metadata);
            decorateElement({ kind: 'field', name: 'count', isStatic: false, isPrivate: false, decorators: [times(3), times(5)], value: undefined, access: publicAccess('count', ['get', 'set']), extra: count.extra, initializers: count.initializers }, metadata);
            decorateElement({ kind: 'field', name: 'ready', isStatic: false, isPrivate: false, decorators: [tag], value: undefined, access: publicAccess('ready', ['get', 'set']), extra: ready.extra, initializers: ready.initializers }, metadata);
            decorateElement({ kind: 'field', name: '#hidden', isStatic: false, isPrivate: true, decorators: [describe], value: undefined, access: {}, extra: hidden.extra, initializers: hidden.initializers }, metadata);

            Final = decorateClass(this, classDecorators, 'Widget', metadata, classExtra);
            Self  = Final;
            runAll(staticExtra, Final);
        }

        #methodInitializers = (runAll(instanceExtra, this), 0);

        [(scaleDecorators = [describe, times(2)], 'scale')](x) { return x + 1; }

        count = run(count.initializers, this, 2);
        #countAfter = (runAll(count.extra, this), 0);

        #level = run(level.initializers, this, 2);
        #levelAfter = (runAll(level.extra, this), 0);
        get level() { return this.#level; }
        set level(value) { this.#level = value; }

        static create() { return new Self(); }

        ready = run(ready.initializers, this, 'yes');
        #readyAfter = (runAll(ready.extra, this), 0);

        get label() { return 'L'; }
        set label(value) { note('set label ' + value); }

        #hidden = run(hidden.initializers, this, 1);
        #hiddenAfter = (runAll(hidden.extra, this), 0);

        static #counter = run(counter.initializers, this, 0);
        static #counterAfter = (runAll(counter.extra, this), 0);

        [(dynamicDecorators = [(note('decorator expression'), describe)], dynamicKey = (note('computed key'), 'dynamic' + ++keyCount))]() { return 'd'; }

        peek() {
            return this.#hidden;
        }

        static {
            runAll(classExtra, Final);
        }
    }

    return Final;
})();

const widget = Widget.create();
note('constructed');
log(widget.scale(4), widget.count, widget.level, widget.ready, widget.label, widget.sealed, widget.peek(), widget.dynamic1());
widget.level = 50;
widget.label = 'x';
log(widget.level, Widget.name, typeof Widget.create);
log(Widget[Symbol.metadata].tags.join(), Object.keys(widget).sort().join());
log(events.join(' / '));

// Access objects read the final value from any object they are given.
// Method decorators run before field decorators.
let access, methodAccess;

class Box {
    static {
        const metadata = Object.create(null);

        decorateElement({ kind: 'method', name: 'open', isStatic: false, isPrivate: false, decorators: [(value, context) => { methodAccess = context.access; }], value: this.prototype.open, access: publicAccess('open', ['get']), extra: [], initializers: [] }, metadata);
        decorateElement({ kind: 'field', name: '#content', isStatic: false, isPrivate: true, decorators: [(value, context) => { access = context.access; }], value: undefined, access: { has: (object) => #content in object, get: (object) => object.#content, set: (object, value) => { object.#content = value; } }, extra: [], initializers: [] }, metadata);
        this[Symbol.metadata] = metadata;
    }

    #content = 'inside';

    open() { return 'opened'; }
}

const box = new Box();
log(access.has(box), access.has({}), access.get(box), (access.set(box, 'changed'), access.get(box)), methodAccess.get(box).call(box), 'set' in methodAccess, typeof access);

// Metadata inherits the parent's.
const remember = (name) => (value, context) => { context.metadata.names = [...(context.metadata.names || []), name]; context.metadata['only' + name] = true; };

class Parent {
    static {
        const metadata = Object.create(null);

        decorateElement({ kind: 'method', name: 'a', isStatic: false, isPrivate: false, decorators: [remember('a')], value: this.prototype.a, access: publicAccess('a', ['get']), extra: [], initializers: [] }, metadata);
        this[Symbol.metadata] = metadata;
    }

    a() {}
}

class Child extends Parent {
    static {
        const metadata = Object.create(Parent[Symbol.metadata]);

        decorateElement({ kind: 'method', name: 'b', isStatic: false, isPrivate: false, decorators: [remember('b')], value: this.prototype.b, access: publicAccess('b', ['get']), extra: [], initializers: [] }, metadata);
        this[Symbol.metadata] = metadata;
    }

    b() {}
}

log(Parent[Symbol.metadata].names.join(), Child[Symbol.metadata].names.join(), Child[Symbol.metadata].onlya, Parent[Symbol.metadata].onlyb, Object.prototype.hasOwnProperty.call(Child[Symbol.metadata], 'onlya'));

// Wrong return values and late initializers are TypeErrors.
const errors = [];
let late;
const element = (kind, decorators) => ({ kind, name: 'x', isStatic: false, isPrivate: false, decorators, value: kind === 'accessor' ? {} : kind === 'field' ? undefined : function() {}, access: {}, extra: [], initializers: [] });

for(const make of [
    () => decorateElement(element('method', [() => 5]), {}),
    () => decorateElement(element('field', [() => ({})]), {}),
    () => decorateElement(element('accessor', [() => 5]), {}),
    () => decorateClass(class Bad {}, [() => 5], 'Bad', {}, []),
    () => decorateElement(element('method', [(value, context) => { late = context; }]), {})
])
    try {
        make();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

try {
    late.addInitializer(() => {});
} catch(error) {
    errors.push('late ' + error.constructor.name);
}

log(errors.join());

// Plain auto-accessors, without decorators.
class Counter {
    #value = 1;
    get value() { return this.#value; }
    set value(next) { this.#value = next; }
    static #shared = 'shared';
    static get shared() { return Counter.#shared; }
    static set shared(next) { Counter.#shared = next; }
    #secretStorage = 'secret';
    get #secret() { return this.#secretStorage; }

    reveal() {
        return this.#secret;
    }
}

const counter = new Counter();
counter.value += 4;
log(counter.value, Counter.shared, counter.reveal(), Object.keys(counter).length, Object.getOwnPropertyNames(Counter.prototype).sort().join());
