// Stress: a tokenizer and a Pratt parser for a small expression language.
// Sticky regular expressions moved by lastIndex, named groups, lookbehind,
// Unicode property escapes, a generator that delegates to a string and keeps
// what yield* returns, an iterator whose return() counts early exits, a switch
// whose default sits in the middle, and continue to a label from inside a switch.
const TOKEN = /(?<space>\s+)|(?<number>\d+(?:\.\d+)?(?:e[+-]?\d+)?)|(?<name>[\p{L}_][\p{L}\p{N}_]*)|(?<op>\*\*|[-+*\/%^(),])/uy;

function* scan(text) {
    TOKEN.lastIndex = 0;

    while(TOKEN.lastIndex < text.length) {
        const at = TOKEN.lastIndex, match = TOKEN.exec(text);

        if(!match)
            throw new SyntaxError(`unexpected ${JSON.stringify(text[at])} at ${at}`);

        const [kind, value] = Object.entries(match.groups).find(([, v]) => v !== undefined);

        if(kind !== 'space')
            yield { kind, value, at };
    }

    return text.length;
}

function* withEnd(text) {
    const length = yield* scan(text);

    yield { kind: 'end', value: '', at: length };
}

const POWER = new Map([['+', [10, 11]], ['-', [10, 11]], ['*', [20, 21]], ['/', [20, 21]], ['%', [20, 21]], ['**', [31, 30]], ['^', [31, 30]]]);

function parse(text, names = {}) {
    const tokens = [...withEnd(text)];
    let i = 0;
    const peek = () => tokens[i], next = () => tokens[i++];

    function expression(minimum) {
        let left, token = next();

        switch(token.kind) {
            case 'number':
                left = +token.value;
                break;
            default:
                throw new SyntaxError('unexpected ' + token.kind + ' ' + token.value);
            case 'name':
                if(peek().value === '(') {
                    next();
                    const args = [];

                    while(peek().value !== ')')
                        args.push(expression(0)), peek().value === ',' && next();

                    next();
                    left = Math[token.value](...args);
                } else
                    left = token.value in names ? names[token.value] : NaN;
                break;
            case 'op':
                if(token.value === '(') {
                    left = expression(0);
                    next();
                } else if(token.value === '-')
                    left = -expression(25);
                else
                    throw new SyntaxError('operator ' + token.value + ' first');
        }

        for(;;) {
            const op = peek().value, [lbp, rbp] = POWER.get(op) ?? [-1];

            if(lbp < minimum)
                return left;

            next();
            const right = expression(rbp);

            left = op === '+' ? left + right : op === '-' ? left - right : op === '*' ? left * right
                 : op === '/' ? left / right : op === '%' ? left % right : left ** right;
        }
    }

    return expression(0);
}

log('precedence', parse('1 + 2 * 3'), parse('2 ** 3 ** 2'), parse('2 ^ 3 ^ 2'), parse('-2 ** 2'), parse('(1 + 2) * 3'));
log('names', parse('π * r ** 2', { π: Math.PI, r: 2 }).toFixed(4), parse('größe_2 % 7', { größe_2: 30 }), parse('x', {}));
log('calls', parse('max(1, min(8, 4), 3) + hypot(3, 4)'), parse('1.5e1 / 3'));

for(const bad of ['1 +', '2 $ 3', '+ 4'])
    try {
        parse(bad);
    } catch(error) {
        log('bad', bad, error.name, error.message);
    }

// The scanner's values, and the generator's own result.
const iterator = scan('a1 2.5');

log('scan', JSON.stringify([...iterator].map((t) => t.kind + ':' + t.value)), JSON.stringify(iterator.next()));

// Early exit from for-of calls return() on the iterator, once.
let closed = 0;
const counted = {
    [Symbol.iterator]() {
        let n = 0;

        return { next: () => ({ value: n++, done: n > 9 }), return: () => (closed++, { done: true }) };
    },
};

outer: for(const n of counted) {
    switch(n % 3) {
        case 0:
            continue outer;
        case 1:
            if(n > 6)
                break outer;
    }
    log('kept', n);
}
log('closed', closed);

const [first, , third] = counted;

log('destructured', first, third, closed);

// Lookbehind, named back references, and matchAll over code points.
log('lookbehind', '$12 and €34 and 56'.match(/(?<=[$€])\d+/gu).join(), /(?<q>['"]).*?\k<q>/.exec(`say "it's" now`)[0]);
log('code points', [...'a😀b'].length, '😀'.codePointAt(0).toString(16), String.fromCodePoint(0x1F600) === '😀', [...'x😀y'.matchAll(/./gu)].map((m) => m.index).join());
