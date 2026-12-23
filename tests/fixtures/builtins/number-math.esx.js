// The Number and Math members the runtime installs that other fixtures leave
// out, and Date.now. Exact cases are logged exactly; other values to 12
// digits, since the spec lets Math approximate (§21.3.2). The inputs near 0
// and the large ones tell an accurate log1p, expm1 or tanh from a naive one.

const round = (x) => typeof x === 'number' && isFinite(x) ? Number(x.toPrecision(12)) : x;

// Number's tests never convert their argument.
log(Number.isNaN(NaN), Number.isNaN('NaN'), Number.isFinite(1), Number.isFinite('1'), Number.isFinite(Infinity), Number.isFinite(null));
log(Number.isInteger(5), Number.isInteger(5.5), Number.isInteger(-0), Number.isInteger('5'), Number.isInteger(Infinity), Number.isSafeInteger(2 ** 53 - 1), Number.isSafeInteger(2 ** 53), Number.isSafeInteger(1.5), Number.isSafeInteger(-(2 ** 53 - 1)));

// trunc, sign and cbrt keep the sign of zero.
log(Object.is(Math.trunc(-0.5), -0), Math.trunc(4.7), Math.trunc(-4.7), Math.trunc('12.9'), Math.trunc(NaN), Math.trunc(-Infinity), Math.trunc(2 ** 60) === 2 ** 60);
log(Math.sign(-3), Math.sign(2), Object.is(Math.sign(-0), -0), Math.sign('x'), Math.cbrt(-27), Math.cbrt(64), Object.is(Math.cbrt(-0), -0), Math.cbrt(Infinity), round(Math.cbrt(2)));

// The logarithms: exact on powers, accurate near 1, and their edges.
log(Math.log2(8), Math.log2(1024), Math.log2(0.25), Math.log2(-1), Math.log2(0), Math.log10(1000), Math.log10(1e-5), Math.log10(0), round(Math.log10(2)));
log(Math.log1p(0), Object.is(Math.log1p(-0), -0), Math.log1p(-1), Math.log1p(-2), round(Math.log1p(1)), round(Math.log1p(1e-10)), Math.log1p(Infinity));

// expm1 is accurate near 0 too.
log(Math.expm1(0), Object.is(Math.expm1(-0), -0), Math.expm1(Infinity), Math.expm1(-Infinity), round(Math.expm1(1)), round(Math.expm1(1e-10)), round(Math.expm1(-1e-10)));

// hypot avoids overflow and treats Infinity before NaN.
log(Math.hypot(3, 4), Math.hypot(), Math.hypot(NaN, Infinity), Math.hypot(NaN, 1), Math.hypot(-5), isFinite(Math.hypot(1e200, 1e200)), round(Math.hypot(1e-200, 1e-200) / 1e-200), round(Math.hypot(1, 2, 2)));

// clz32 converts to a 32-bit unsigned integer first.
log(Math.clz32(1), Math.clz32(0), Math.clz32(-1), Math.clz32(0.5), Math.clz32(2 ** 32), Math.clz32('8'), Math.clz32(2 ** 31));

// The hyperbolic functions.
log(Math.sinh(0), Object.is(Math.sinh(-0), -0), round(Math.sinh(1)), round(Math.sinh(-1e-10) / 1e-10), Math.sinh(1000), Math.sinh(-1000));
log(Math.cosh(0), round(Math.cosh(-1)), Math.cosh(1000), Math.tanh(Infinity), Math.tanh(-Infinity), Object.is(Math.tanh(-0), -0), round(Math.tanh(0.5)), Math.tanh(1000), Math.tanh(-1000), round(Math.tanh(1e-10) / 1e-10));

log(Math.asinh(1e-300), round(Math.asinh(1e-10) / 1e-10), round(Math.asinh(-1e300)), Math.atanh(5e-324), round(Math.atanh(-1e-10) / 1e-10), Math.atanh(1), Math.atanh(-1.5));

// Date.now is the current time value.
const now = Date.now()
    , time = new Date().getTime();

log(typeof now, Math.abs(time - now) < 1000, now === Math.floor(now));
