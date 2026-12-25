// Stress: a configuration reader whose source leans on the lexer and on sloppy
// Script rules. ASI after return and before ++, a comment holding a line break
// that ends a return, a regular expression right after if (...), HTML-like
// comments, keywords as property names, identifiers named let, of, yield, await,
// async, get, set and static, escaped and non-ASCII identifiers, labels on a
// function declaration, functions declared in blocks and in an if, and number
// members read with two dots.
var source = `
# comment
name = demo
class = widget
default = 3
let = 10
`;

var config = {}, let = 'let is a name here', of = [], yield = 'y', await = 'a', async = 'as', get = 'g', set = 's', static = 'st';

for (var line of source.split('\n'))
    if (/^\s*(#|$)/.test(line)) continue
    else {
        var [key, value] = line.split(/\s*=\s*/)
        config[key] = isNaN(value) ? value : +value
    }

log('config', config.name, config.class, config.default, config.let, config['let'] === config.let)
log('names', let, yield, await, async, get, set, static, of.length)

// No semicolons: the line break ends the statement where the grammar says.
var a = 1, b = a
++b
var c = a
-1
log('asi', a, b, c)

function early() {
    return
    'never'
}

function commented() {
    return /*
    */ 'also never'
}

function kept() {
    return /* same line */ 'kept'
}

log('return', early(), commented(), kept())

// A regular expression right after the parenthesis of an if, and divisions
// that look like one.
var hits = 0, x = 8, y = 2, z = 2
if (x) /=+/.test('a=b') && hits++
var ratio = x /y/ z, again = x / y / z
log('slashes', hits, ratio, again, '/*'.length, `//`.length, /[/]/.test('/'), /\//.source)

x = 1 <!-- the rest of this line is a comment, in a Script
--> so is this line, since only white space precedes the arrow
log('html comments', x)

// Keywords as property names, and members of number literals.
var reserved = { if: 1, new: 2, typeof: 3, class: 4, function: 5, delete: 6, in: 7, enum: 8, null: 9, true: 10 }
log('keywords', reserved.if + reserved.new + reserved.typeof, reserved.class, reserved.enum, reserved.null, reserved.true, Object.keys(reserved).length)
log('number members', 1..toString(), 1 .toFixed(1), 1.5.toFixed(0), 0x10.toString(2), (2).toString(), 5e1.valueOf())

// Escapes in identifiers, and identifiers outside ASCII.
var \u0061lpha = 'alpha', \u{62}eta = 'beta', π = 3.14, caf\u00e9 = 'cafe', $ = '$', _ = '_', ǅ = 'dz'
log('identifiers', alpha, beta, π, café, $ + _, ǅ, typeof \u0061lpha)

// Functions in blocks and if statements: hoisted as var, as in a browser.
{
    function inBlock() { return 'block' }
}
if (true) function inIf() { return 'if' }
else function notThis() { return 'else' }
labelled: function inLabel() { return 'label' }
log('annex b', inBlock(), inIf(), typeof notThis, inLabel())

// Mapped arguments in a sloppy function, and a sloppy this.
function mapped(first, second) {
    arguments[0] = 'changed'
    second = 'also'
    return [first, arguments[1], arguments.length, typeof this]
}
log('arguments', mapped('one', 'two').join(), mapped('one').join())

// Strange but empty statements, and operators run together.
;;; if (a) ; else ; for (;;) break; while (0); do ; while (0) void 0
var p = 1, q = 2
log('operators', p+++q, p, - -p, +-+p, typeof typeof p, void void p, !!-~0, '3' - - '2', [] + [] === '')

// A tagged template's strings are one object per site.
var tag = (strings) => strings
var site = () => tag`same`
log('template site', site() === site(), tag`same` === tag`same`, Object.isFrozen(site()), site().raw[0])

// Several labels on one statement, and a block left by its label.
first: second: for (var i = 0; i < 3; i++) {
    block: {
        if (i === 1) break block
        if (i === 2) continue first
        log('labels', i)
    }
}
