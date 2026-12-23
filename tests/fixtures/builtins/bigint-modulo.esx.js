// BigInt.asIntN / asUintN (§21.2.2.1-2): a BigInt modulo 2^bits. Operators on
// BigInts throw (CONTRACT.md D5), so the values are written out.

const show = (value) => typeof value + ':' + String(value);
const values = ['0', '1', '-1', '127', '128', '255', '256', '-128', '-129', '-256', '9223372036854775808', '-9223372036854775808'
    , '18446744073709551615', '18446744073709551616', '123456789012345678901234567890', '-123456789012345678901234567890'].map(BigInt);

for(const bits of [0, 1, 7, 8, 9, 63, 64, 65, 200])
    log(bits, values.map((value) => String(BigInt.asIntN(bits, value))).join(), values.map((value) => String(BigInt.asUintN(bits, value))).join());

// The arguments convert: ToIndex for the width, ToBigInt for the value.
log(show(BigInt.asIntN('8', 255n)), show(BigInt.asUintN(8.9, BigInt('-1'))), show(BigInt.asUintN(-0.5, 5n)), show(BigInt.asIntN(undefined, 5n)));
log(show(BigInt.asIntN(8, true)), show(BigInt.asUintN(8, '-1')), show(BigInt.asIntN(8, { valueOf() { return 200n; } })), show(BigInt.asIntN(2 ** 53 - 1, BigInt('-5'))));

const errors = [];

for(const action of [() => BigInt.asIntN(-1, 1n), () => BigInt.asIntN(Infinity, 1n), () => BigInt.asIntN(8, 1), () => BigInt.asUintN(8, undefined), () => BigInt.asUintN(8, Symbol()), () => BigInt.asIntN(1n, 1n), () => BigInt.asUintN(8, 'x'), () => BigInt.asUintN(2 ** 53 - 1, BigInt('-1'))])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join(), BigInt.asIntN.length, BigInt.asUintN.length);
