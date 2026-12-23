// Corpus §1 (xscript/test.esx.js): template literals.
var name = "ESX";
var a = 123
    , b = 456;

log(`hello world`, `hello ${name}`);
log(`${a} + ${b} = ${ a + b }`, `max: ${ a > b? a: b }`);
log("`hello ${world}`");
log(/`([^\\`]*|\\.)?`/i.test("`x`"));
log(`line one
line two
line three`);
log(`outer ${ `inner ${ a }` } end`);

function tag(strings, ...vals) {
    return strings.raw?.[0] + vals.join('');
}

log(tag`path: C:\\new\\file ${ a }`);

function parts(strings) {
    return [strings.length, strings[0], strings.raw[0]];
}

log(parts`a\tb${1}`);
log(`${{ toString() { return "custom"; } }}`);
