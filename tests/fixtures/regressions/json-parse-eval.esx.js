// JSON.parse checks a text with one pass of each token pattern and a pass per level of
// nesting, then lets the engine build the value; any other text, and one nested deeper
// than its passes go, is read by the parser, which finds the error. Both must agree.
const bs = String.fromCharCode(92), char = String.fromCharCode;
const parse = (text) => {
    try {
        return JSON.stringify(JSON.parse(text));
    } catch(error) {
        return error.name;
    }
};

for(const depth of [1, 63, 64, 65, 200])
    log(depth, parse('['.repeat(depth) + '1' + ']'.repeat(depth)) === '['.repeat(depth) + '1' + ']'.repeat(depth), parse('{"a":'.repeat(depth) + '0' + '}'.repeat(depth)).length);

const numbers = ['0', '-0', '1e400', '-1e400', '5e-324', '2e-324', '0.1', '1.7976931348623157e308', '9007199254740993', '123456789012345678901234567890', '1E+2', '-1.5e-7', '4.35', '0.30000000000000004'];
log(numbers.map((text) => Object.is(JSON.parse(text), Number(text))).join());
log(numbers.map((text) => Object.is(JSON.parse('[' + text + ']')[0], Number(text))).join());

const kept = [0x2028, 0x2029, 0xAD, 0x200B, 0x200E, 0xFEFF, 0xFFFE, 0x7F, 0xA0].map((code) => JSON.parse('"a' + char(code) + 'b"'));
log(kept.map((text) => text.length + ':' + text.charCodeAt(1).toString(16)).join());
log(JSON.parse('"' + bs + 'u0041' + bs + 'ud800' + bs + 'uDE00' + bs + '"' + bs + bs + bs + '/' + bs + 'b"').split('').map((c) => c.charCodeAt(0).toString(16)).join());
log(parse('"' + bs + 'u004"'), parse('"' + bs + 'x41"'), parse('"' + bs + "'" + '"'), parse('"' + bs + 'U0041"'), parse(bs + '"a"'));

const proto = JSON.parse('{"__proto__": 1, "a": 2}');
log(Object.keys(proto), Object.hasOwn(proto, '__proto__'), Object.getPrototypeOf(proto) === Object.prototype);
log(Object.keys(JSON.parse('{"b":1,"2":2,"1":3,"a":4}')), JSON.parse('{"a":1,"a":2,"b":3}').a, parse(' \t\n\r[ 1 , { "k" : [ ] } ]\r\n'));
log(JSON.parse('[' + Array.from({ length: 20000 }, (_, i) => i).join(',') + ']').reduce((a, b) => a + b, 0));
log(JSON.parse('{"a":[1,2],"b":{"c":3}}', (key, value) => typeof value === 'number' ? value * 2 : value).b.c);

const refused = ['[1,]', '{"a":1,}', '[1 2]', '- 1', '-', '{a:1}', "['x']", '[01]', '1 2', '', ' ', '[]]', '[[]', '{"a"}', '{"a":}', '{,}', '[,]', '[,1]', '{"a":1 "b":2}',
    '/*c*/1', '1//c', '0x10', '.5', '+1', '1.', '1e', 'Infinity', 'NaN', 'undefined', "'s'", 'tru', 'nulll', 'true false', '"a" "b"', '{"a":1}{"b":2}', '[1][2]', '{1:2}', '{[]:1}', '{null:1}'];
log(refused.map(parse).join());
log([char(1), char(2), '[' + char(1) + ']', '"' + char(1) + '"', '"' + char(9) + '"', char(11) + '1', char(0xA0) + '1', char(0xFEFF) + '1', '1' + char(12), '[' + char(0x2028) + ']', '@', '[@]', '"' + bs + '"'].map(parse).join());
