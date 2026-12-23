// An anonymous function has an own name "" where NamedEvaluation does not
// name it (§15.2.5, §15.3.4), and a class field under a computed key names the
// function it holds by that key (§15.7.10).

const quote = (text) => '<' + text + '>';
const show = (fn) => quote(fn.name) + (Object.prototype.hasOwnProperty.call(fn, 'name') ? '' : ' inherited');

const list = [function() {}, () => 1, function*() {}, async function() {}, async () => 2, async function*() {}, class {}];
log(list.map(show).join(' '));

log(show((function() { return function() {}; })()), show((0, function() {})), show([() => 0][0]));

// NamedEvaluation still wins.
const named = function() {};
const arrow = () => 0;
let assigned;
assigned = function*() {};
const object = { method() {}, property: function() {}, ['comp' + 'uted']: () => 0, [Symbol.iterator]: function() {} };
log(show(named), show(arrow), show(assigned), show(object.method), show(object.property), show(object.computed), show(object[Symbol.iterator]));

// Class fields: plain, computed (a string, a symbol), static, and private keys.
const key = 'dynamic';
const symbol = Symbol('tag');

class Holder {
    plain = function() {};
    [key] = () => 0;
    [symbol] = function() {};
    static [key + 'Static'] = class {};
    #secret = () => 0;
    notAnonymous = named;

    secretName() {
        return this.#secret.name;
    }
}

const holder = new Holder();
log(show(holder.plain), show(holder.dynamic), show(holder[symbol]), show(Holder.dynamicStatic), quote(holder.secretName()), show(holder.notAnonymous));

// A name "" is still replaced by a later explicit definition.
const later = (() => () => 0)();
Object.defineProperty(later, 'name', { value: 'chosen' });
log(later.name);
