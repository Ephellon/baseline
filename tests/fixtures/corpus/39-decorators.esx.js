// @compiled-only
// Decorators (TC39 stage 2.7) and auto-accessors, with decorator metadata.
// No engine runs them yet; 39-decorators.ref.js writes each class out by hand.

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

let keyCount = 0;

@sealed
@tag
class Widget {
    @describe @times(2) scale(x) { return x + 1; }
    @times(3) @times(5) count = 2;
    @bounded accessor level = 2;
    @tag static create() { return new Widget(); }
    @tag ready = 'yes';
    @describe get label() { return 'L'; }
    @describe set label(value) { note('set label ' + value); }
    @describe #hidden = 1;
    @describe static #counter = 0;
    @(note('decorator expression'), describe) [(note('computed key'), 'dynamic' + ++keyCount)]() { return 'd'; }

    peek() {
        return this.#hidden;
    }
}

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
    @((value, context) => { access = context.access; }) #content = 'inside';

    @((value, context) => { methodAccess = context.access; }) open() { return 'opened'; }
}

const box = new Box();
log(access.has(box), access.has({}), access.get(box), (access.set(box, 'changed'), access.get(box)), methodAccess.get(box).call(box), 'set' in methodAccess, typeof access);

// Metadata inherits the parent's.
const remember = (name) => (value, context) => { context.metadata.names = [...(context.metadata.names || []), name]; context.metadata['only' + name] = true; };

class Parent { @remember('a') a() {} }
class Child extends Parent { @remember('b') b() {} }
log(Parent[Symbol.metadata].names.join(), Child[Symbol.metadata].names.join(), Child[Symbol.metadata].onlya, Parent[Symbol.metadata].onlyb, Object.prototype.hasOwnProperty.call(Child[Symbol.metadata], 'onlya'));

// Wrong return values and late initializers are TypeErrors.
const errors = [];
let late;

for(const make of [
    () => class { @(() => 5) m() {} },
    () => class { @(() => ({})) f = 1; },
    () => class { @(() => 5) accessor a; },
    () => { @(() => 5) class Bad {} },
    () => class { @((value, context) => { late = context; }) m() {} }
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
    accessor value = 1;
    static accessor shared = 'shared';
    accessor #secret = 'secret';

    reveal() {
        return this.#secret;
    }
}

const counter = new Counter();
counter.value += 4;
log(counter.value, Counter.shared, counter.reveal(), Object.keys(counter).length, Object.getOwnPropertyNames(Counter.prototype).sort().join());
