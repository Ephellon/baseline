// Generators run lazily: nothing executes until next(), next(v) sends v in as the
// value of `yield`, and an infinite generator works.
// The Nov 26 build ran the whole body as soon as the generator was created.
var steps = [];

function* g() {
    steps.push('start');

    var got = yield 1;

    steps.push('got ' + got);

    yield got + 1;

    steps.push('end');
}

var it = g();

log(steps.length);
log(it.next());
log(it.next(41));
log(steps);
log(it.next());
log(steps);

function* naturals() {
    var n = 0;

    while(true)
        yield n++;
}

var nat = naturals();

log(nat.next().value, nat.next().value, nat.next().value);
