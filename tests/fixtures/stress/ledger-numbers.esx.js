// Stress: a ledger that keeps money in integer cents and leans on the number
// handling no ledger should depend on. Remainders of negatives, splitting a
// bill so the cents add up, legacy octal and non-octal decimal literals (this
// is a sloppy Script), overflow through the bitwise operators, number-to-string
// at the exponent boundaries, Math.max and Math.min given strings and arrays,
// and dates past the end of a month, in UTC. BigInts appear only where
// CONTRACT.md D5 lets them: literals, BigInt(), asIntN and asUintN, and ===.
const entries = [
    ['rent', -125000],
    ['salary', 420000],
    ['coffee', -455],
    ['refund', 0x1f],
    ['fee', -0b111],
    ['interest', 0o17],
    ['split', -7],
];

const cents = (n) => `${n < 0 ? '-' : ''}${Math.trunc(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, '0')}`;

let balance = 0;

for(const [, amount] of entries)
    balance += amount;

log('balance', cents(balance), cents(-5), cents(0), -7 % 2, 7 % -2, -0 % 5, 5.5 % 2, -5.5 % -2);

// Split a bill: the remainder goes to the first shares, so the parts add up.
function split(total, ways) {
    const share = Math.trunc(total / ways), extra = total - share * ways;

    return Array.from({ length: ways }, (_, i) => share + (i < Math.abs(extra) ? Math.sign(extra) : 0));
}

log('split', split(10000, 3).map(cents).join(' '), split(-100, 3).map(cents).join(' '), split(-100, 3).reduce((a, b) => a + b));

// The BigInt forms D5 allows.
const ids = [0x1fn, -0b111n, 0o17n, BigInt('  42  '), BigInt(true), BigInt(Number.MAX_SAFE_INTEGER), BigInt('-0')];

log('bigint', ids.map(String).join(), ids[0] === 31n, ids[6] === 0n, typeof ids[1], 'id ' + ids[2], (255n).toString(16), (-255n).toString(36));
log('bigint wrap', ...[BigInt.asIntN(8, 255n), BigInt.asUintN(8, -1n), BigInt.asIntN(64, BigInt('9223372036854775808')), BigInt.asUintN(1, 3n)].map(String), Number(BigInt.asUintN(64, -1n)));
log('bigint keys', new Map([[1n, 'one']]).get(1n), new Set([1n, 1n, 2n]).size, [1n].includes(1n), [3n, 1n, -1n].sort().join(), Object.is(-0n, 0n));

for(const attempt of [() => BigInt(1.5), () => BigInt('1n'), () => BigInt(undefined), () => +1n, () => Math.max(1n), () => isNaN(1n), () => JSON.stringify([1n])])
    try {
        log('no', String(attempt()));
    } catch(error) {
        log('throws', error.name);
    }

// Legacy literals, valid only outside strict code.
log('legacy', 010, 08, 019.5, 0777, '\101\x42\u0043', '\8\9', 1_000.000_1, 0.1e1_0);
log('exponents', 2 ** 3 ** 2, (-2) ** 3, 2 ** -1, (-8) ** (1 / 3), 0 ** 0, NaN ** 0, (-0) ** -1);
log('bits', ~~(2 ** 31), 2 ** 32 >>> 0, -1 >>> 0, -1 >>> 31, 1 << 32, 1 << 31, 5 >> -30, ~-1, 0x7fffffff + 1 | 0, 2 ** 53 | 0, -(2 ** 31) >> 31);
log('strings', (1e21).toString(), (1e20).toString(), (1e-7).toString(), (0.000001).toString(), (-1e-7).toFixed(10), (123.456).toPrecision(4), (0).toExponential(), (255).toString(16).padStart(4, '0'), (0.5).toString(2), (-255).toString(36));
log('parse', Number('  \n42\t'), Number(''), Number('1_000'), Number('-0x10'), parseInt('-0x10'), parseInt('08'), parseFloat('.5e1x'), Number('Infinity'), Number('infinity'), parseInt('123', 1), parseInt('z', 36));
log('coerce', +[], +[5], +[1, 2], +{}, [] + {}, [1, 2] + [3], +null, +undefined, +true, +'', 1 + - + + + - + 1, '3' * '4', '3' + 4 * '5');
log('float', 0.1 + 0.2 === 0.3, Math.abs(0.1 + 0.2 - 0.3) < Number.EPSILON, 2 ** 53 + 1 === 2 ** 53, Number.isSafeInteger(2 ** 53), 9007199254740993, 0.1 * 3, 1 / 3, 100 * 1.1);
log('zero', Object.is(-0, 0), 1 / -0, -0 === 0, [-0].includes(0), [NaN].includes(NaN), [NaN].indexOf(NaN), Math.sign(-0), (-0).toString(), `${-0}`, JSON.stringify(-0), String(-0), -0 + '');
log('round', Math.round(2.5), Math.round(-2.5), Math.round(0.49999999999999994), Math.max(), Math.min(), Math.min([]), Math.max([2], '3'), Math.max('5') + 1, Math.min('7', '10'));

// Month ends, leap days and two-digit years, in UTC.
const day = (...parts) => new Date(Date.UTC(...parts)).toISOString().slice(0, 10);

log('dates', day(2023, 1, 29), day(2024, 1, 29), day(2023, 12, 1), day(2024, 0, 0), day(99, 0), day(2024, -1, 31), new Date(NaN).getTime(), isNaN(new Date('nope')));
