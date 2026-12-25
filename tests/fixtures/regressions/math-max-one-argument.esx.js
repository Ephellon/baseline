// Math.max and Math.min given one argument returned it unconverted, so
// Math.max('5') + 1 was '51', and they stopped converting at the first NaN
// (math-max-one-argument, math-max-nan; §21.3.2.24-25).
log(typeof Math.max('5'), Math.max('5') + 1, Math.min('7') + 1, Math.max(null), Math.min(true), Math.max([4]), Math.max(undefined));
log(Math.max('5', '6') + 1, Math.min([2], '3'), Math.max(), Math.min(), 1 / Math.max(-0, 0), 1 / Math.min(0, -0), 1 / Math.max(-0));

let calls = 0;
const counted = { valueOf() { return ++calls; } };

log(Math.max(counted, NaN, counted), calls, Math.min(counted, NaN, counted), calls);
log(Math.max({ [Symbol.toPrimitive]: () => 8 }, 3), Math.max.length, Math.min.length);

for(const value of [1n, Symbol('s')])
    try {
        Math.max(value);
    } catch(error) {
        log('throws', error.name);
    }
