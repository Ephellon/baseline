// Number.prototype.toString(radix) (§21.1.3.6) for a radix other than 10.
// JScript writes large values as "5.v1j4f4ds7at(e+13)"; the runtime's digits
// are V8's, so these match Node.

const values = [0, -0, 1, -1, 255, -255.5, 0.5, 0.1, 1 / 3, 123.456, 2e-7, 2 ** 53, 2 ** 53 + 2, 2 ** 60, 1e21, -1e21, 1e300, 5e-324, 2 ** -1022, 1.7976931348623157e308, 4294967295.75];

for(const radix of [2, 3, 7, 8, 16, 32, 36])
    log(radix, values.map((value) => value.toString(radix)).join(' '));

// Radix 10 is the native conversion; the others round-trip through parseInt.
log((255).toString(10), (255).toString(), String(255), (36 ** 5).toString(36), parseInt((123456789).toString(7), 7));
log(Number.prototype.toString.call(new Number(10), 2), (10).toString('16'), (10).toString(16.9), NaN.toString(2), (-Infinity).toString(36));

const errors = [];

for(const action of [() => (1).toString(1), () => (1).toString(37), () => (1).toString(0), () => Number.prototype.toString.call('1', 2), () => Number.prototype.toString.call({}, 2)])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
