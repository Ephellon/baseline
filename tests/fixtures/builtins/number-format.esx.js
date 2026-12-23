// Number.prototype.toFixed / toExponential / toPrecision (§21.1.3.3, .2, .5):
// the exact value rounds, a tie going up. JScript's native ones round a
// nearby 17-digit decimal: (24.9915).toFixed(3) would be "24.992".

const values = [0, -0, 1, -1, 0.5, 1.5, 2.5, -2.5, 24.9915, 1.005, 9.995, 0.1, 1 / 3, 123.456, 59.7085, 1e-7, 5e-324, 1e21, 123456789.987654321, 0.000001234, 1.7976931348623157e308];

for(const digits of [0, 1, 2, 3, 10, 20])
    log('toFixed', digits, values.map((value) => value.toFixed(digits)).join(' '));

for(const digits of [0, 2, 5, 16, 20])
    log('toExponential', digits, values.map((value) => value.toExponential(digits)).join(' '));

for(const digits of [1, 2, 5, 7, 17, 21])
    log('toPrecision', digits, values.map((value) => value.toPrecision(digits)).join(' '));

// The optional arguments, conversions and the non-finite values.
log((1.5).toFixed(), (12.5).toPrecision(), (123.456).toPrecision(undefined), (0).toExponential(), (15).toExponential(), (2.5).toFixed('1'), (2.45).toFixed(1.9));
log(NaN.toFixed(2), Infinity.toExponential(3), (-Infinity).toPrecision(4), NaN.toPrecision(200), Infinity.toExponential(200));

const errors = [];

for(const action of [() => (1).toFixed(-1), () => (1).toFixed(101), () => (1).toFixed(Infinity), () => (1).toExponential(101), () => (1).toPrecision(0), () => (1).toPrecision(101), () => NaN.toFixed(101), () => Number.prototype.toFixed.call('1', 2)])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
