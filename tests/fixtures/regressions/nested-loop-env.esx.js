// A `let` loop whose callbacks capture its variable, inside a function expression
// inside a function: the loop's environment belongs to the inner function. Compiled
// code took it for a variable of the outer one, passed it in from outside, and so
// read an undefined environment (markdown's renderTable, when first compiled).
function outer(rows) {
    const inner = function(count) {
        const out = [];

        loop: for(let line = 0; line < count; ++line)
            out.push(rows.map(function(row) { return row + line; }));

        return out;
    };

    return inner(2);
}

log(JSON.stringify(outer([10, 20])));

// The same with an arrow and a const in the loop, one function deeper.
function deeper() {
    return function() {
        const grow = () => {
            const seen = [];

            each: for(let step = 0; step < 3; ++step) {
                const twice = step * 2;

                seen.push(() => step + ':' + twice);
            }

            return seen.map((get) => get()).join(' ');
        };

        return grow();
    }();
}

log(deeper());
