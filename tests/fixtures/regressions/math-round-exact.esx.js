// Math.round added 0.5 and floored, and the addition rounds first:
// 0.49999999999999994 gave 1, and an odd integer above 2^52 moved to an even
// one (math-round-below-half, math-round-odd-integer; §21.3.2.28).
log(Math.round(0.49999999999999994), Math.round(-0.49999999999999994), Math.round(4503599627370497), Math.round(-4503599627370497));
log(Math.round(4503599627370495.5), Math.round(-4503599627370495.5), Math.round(2.5), Math.round(-2.5), Math.round(0.5), Math.round(-0.5));
log(Math.round(-0.4), Math.round(-0), Math.round(1e300), Math.round(-1e-300), Math.round(NaN), Math.round(-Infinity));
log(Math.round('2.5'), Math.round({ valueOf: () => 7.5 }), Math.round(), Math.round(null));
