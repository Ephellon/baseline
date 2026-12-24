// String objects (§10.4.3): `new String` gives one index property per
// character, String() converts, a strict function's `this` is the string
// itself, and a sloppy function's boxed `this` still reads its characters.

const s = new String('hello');

log(typeof s, s.length, s[0], s[1], s[4], s[5], s['-0'], s[1.5]);
log(0 in s, 4 in s, 5 in s, 'length' in s);
log(Object.keys(s).join(), Object.getOwnPropertyNames(s).join());

const seen = [];

for(const key in s)
    seen.push(key);

log(seen.join());
log(JSON.stringify(Object.getOwnPropertyDescriptor(s, '1')), JSON.stringify(Object.getOwnPropertyDescriptor(s, 'length')));
log(Object.getOwnPropertyDescriptor(s, '5') === undefined, Object.hasOwn(s, 0), Object.hasOwn(s, 5), Object.hasOwn('ab', 1));
log(s == 'hello', s === 'hello', String(s), s + '!', s.toUpperCase(), s instanceof String);
log(JSON.stringify(s), JSON.stringify([...s]), Array.from(s).length, Object.values(s).join(''));
log(new String().length, new String(12)[1], new String(true)[3], new String('a').hasOwnProperty('0'));

// An object that only inherits String.prototype is no String object.
log(Object.keys(Object.create(String.prototype)).length, Object.getOwnPropertyNames(Object.create(String.prototype)).length);

// Called, String converts and makes no object (§22.1.1.1 step 2).
log(typeof String('x'), String(), String(undefined), String(null), String(12.5), String([1, 2]), String({ toString() { return 'obj'; } }));
log(String(Symbol('tag')), String(Symbol()), String(Symbol.iterator));

try {
    new String(Symbol('x'));
    log('no throw');
} catch(error) {
    log(error instanceof TypeError);
}

log(String.name, String.length, String.prototype.constructor === String, String.fromCharCode(104, 105), String.raw`a${1}b`, String.fromCodePoint(0x1F600).length);

// A strict function's `this` is the string (§10.2.1.2); a String object
// passed as `this` stays an object.
function strictType() {
    'use strict';
    return typeof this;
}

function strictSelf() {
    'use strict';
    return this;
}

log(strictType.call('ab'), strictSelf.call('ab') === 'ab', strictType.call(new String('ab')), strictSelf.call(s) === s);
log([0].map(strictType, 'ab')[0], [0].map(function() { 'use strict'; return this[1]; }, 'cd')[0]);

String.prototype.strictFirst = function() {
    'use strict';
    return [typeof this, this[0], this.length].join();
};

log('xyz'.strictFirst());

// A sloppy function's `this` is a String object (§10.2.1.2 step 6.b); its
// characters read, through an arrow too.
String.prototype.sloppyAt = function(index) {
    return [typeof this, this[index], this[0], this['1'], this[9], this.length].join();
};

log('xyz'.sloppyAt(2), s.sloppyAt(1));

function sloppy(index) {
    return this[index];
}

log(sloppy.call('pq', 1), sloppy.call('pq', 2), sloppy.call([7, 8], 1), sloppy.call({ 0: 'o' }, 0));

const outer = function() {
    return (() => this[1])();
};

log(outer.call('mn'));

// Methods, getters and setters read their characters too.
const holder = {
    first() {
        return this[0];
    }
};

class Letters {
    at(index) {
        return this[index];
    }

    get second() {
        return this[1];
    }
}

log(holder.first.call('qr'), Letters.prototype.at.call('st', 1), Object.getOwnPropertyDescriptor(Letters.prototype, 'second').get.call('uv'));

delete String.prototype.strictFirst;
delete String.prototype.sloppyAt;
