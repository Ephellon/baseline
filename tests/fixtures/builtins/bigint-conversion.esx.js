// BigInt(value) (§21.2.1.1): NumberToBigInt for an integral Number, ToBigInt
// (§7.1.13) with StringToBigInt (§7.1.14) for everything else.

const show = (value) => typeof value + ':' + String(value);
const strings = ['', '   ', '12', ' 12 ', '+5', '-5', '-0', '+0', '007', '-007', '0x1f', '0X1F', '0o17', '0O17', '0b101', '0B101', '\u00a0 42 \u2028', '\t\n9\r', '123456789012345678901234567890'];

log(strings.map((text) => show(BigInt(text))).join());
log(BigInt('-0') === BigInt(0), BigInt('-000') === 0n, BigInt('0x10') === 16n);
log(show(BigInt(true)), show(BigInt(false)), show(BigInt(42)), show(BigInt(-0)), show(BigInt(2 ** 60)), show(BigInt(-(2 ** 60))), show(BigInt(10n)));
log(show(BigInt({ valueOf() { return 7; } })), show(BigInt({ valueOf() { return '0x20'; } })), show(BigInt({ toString() { return '9'; } })), show(BigInt([5])));

const errors = [];

for(const value of ['1e3', '0x', '-0x10', '1_000', '0b102', '12a', '1.5', ' - 1', 1.5, NaN, Infinity, undefined, null, Symbol(), { valueOf() { return Symbol(); } }, {}])
    try {
        BigInt(value);
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

try {
    new BigInt(1);
} catch(error) {
    log(error.constructor.name);
}
