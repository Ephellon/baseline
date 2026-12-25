// JSON.parse reads numbers by character codes and takes each run of a string's plain
// characters whole. Each path: numbers whose fraction or exponent is incomplete, signs
// and zeros, every escape, long runs between escapes, and the texts it must refuse.
const parse = (text) => {
    try {
        return JSON.stringify(JSON.parse(text));
    } catch(error) {
        return error.name;
    }
};

log(parse('0'), parse('-0'), parse('12.5e-3'), parse('1E+2'), parse('-1.25'), parse('9007199254740993'));
log(parse('1.'), parse('1e'), parse('1e+'), parse('-'), parse('01'), parse('.5'), parse('+1'), parse('--1'));
log(parse('[1,2.5,-3e2,0]'), parse('{"n":-0.0,"m":1e-7}'), Object.is(JSON.parse('-0'), -0));
log(parse('"plain text"'), parse('"tab\\there"'), parse('"quote \\" and \\\\ and \\/"'), parse('"\\b\\f\\n\\r\\t"'));
log(parse('"\\u0041\\u00e9\\u2603"'), parse('"\\uD83D\\uDE00"'), parse('"\\u12"'), parse('"\\x41"'), parse('"\\u12G4"'));
log(parse('"a' + 'b'.repeat(500) + '\\n' + 'c'.repeat(500) + '"').length, parse('"unterminated'), parse('"bad \\'));
log(parse('"control \u0001 char"'), parse('"new\nline"'), parse('"\u2028 and \u2029"'));
log(parse('true'), parse('false'), parse('null'), parse('tru'), parse('nul'), parse('True'));
log(parse('{"a":[{"b":"c"}],"__proto__":1,"a":2}'), parse(' \t\n\r{ "k" : [ 1 , "x" ] } '), parse('{"a":1,}'), parse('[1,]'));
