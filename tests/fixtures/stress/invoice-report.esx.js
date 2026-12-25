// Stress: an invoice report, written the way few people would write one.
// switch (true) for tax bands, labelled blocks left with break, do-while (false)
// as a block that continue leaves, comma expressions in returns and loop heads,
// destructuring whose defaults read earlier bindings and computed keys, getters
// with numeric names, a tagged template for the columns, and money rounded at
// the edges of toFixed (1.005, -0.001, -0).
const field = 'price';

const lines = [
    { sku: 'A-1', qty: 3, price: 19.99, discount: (p) => p * 0.9 },
    { sku: 'B-22', qty: 1, price: 1.005 },
    { sku: 'C-333', price: 0.1, tax: 'none' },
    { sku: 'D-4', qty: 2, [field]: 250, tax: 'luxury' },
    { sku: 'E-55', qty: 0, price: 99 },
];

function band(amount, kind) {
    switch(true) {
        case kind === 'none':
            return 0;
        case amount > 400:
            if(kind === 'luxury')
                return 0.2;
        // Falls through on purpose: a large ordinary amount pays the high rate.
        case amount > 100:
            return 0.1;
        default:
            return 0.05;
    }
}

function lineTotal(line) {
    const { qty = 1, [field]: unit = 0, discount, tax = qty > 1 ? 'bulk' : 'single', ...rest } = line;
    let net = discount?.(unit) ?? unit;

    return net *= qty, [net, band(net * 1, tax), Object.keys(rest).join('+')];
}

const columns = (strings, ...values) => strings.raw.map((text, i) => text + (i < values.length ? String(values[i]).padStart(9) : '')).join('');

let total = 0, taxTotal = 0, skipped = [];

report: {
    for(let i = 0, line; (line = lines[i]); i++) {
        do {
            if(!line.qty && 'qty' in line) {
                skipped.push(line.sku);
                continue; // leaves the do-while, not the for
            }

            const [net, rate, other] = lineTotal(line);

            total += net, taxTotal += net * rate;
            log(columns`${line.sku}|${net.toFixed(2)}|${(rate * 100).toFixed(0)}%|${other}`);
        } while(false);
    }

    if(skipped.length)
        log('skipped', skipped.join());

    if(total < 1e6)
        break report;

    log('unreachable');
}

const summary = {
    get 0() { return total.toFixed(2); },
    get 1() { return taxTotal.toFixed(2); },
    get length() { return 2; },
};

log('summary', Array.from(summary).join(' / '));
log('rounding', (1.005).toFixed(2), (-0.001).toFixed(2), (-0).toFixed(2), (0.5).toFixed(0), (1.5).toFixed(0), (2.5).toFixed(0));
log('cents', Math.round(1.005 * 100) / 100, Math.round((1.005 + Number.EPSILON) * 100) / 100, Math.round(-0.5), 1 / Math.round(-0.4));
log('due', ((t, r) => (t + r).toFixed(2))(total, taxTotal), void 0 ?? 'none');
