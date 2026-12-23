// Control flow: labels, switch with `default` in the middle and the order its
// tests run in, finally blocks overriding completions, and loop closures.
function labels() {
    const out = [];

    outer: for(let i = 0; i < 3; i++) {
        for(let j = 0; j < 3; j++) {
            if(j === 1)
                continue outer;

            if(i === 2)
                break outer;

            out.push(i + ":" + j);
        }
    }

    block: {
        out.push("in block");

        if(out.length)
            break block;

        out.push("never");
    }

    return out.join(" ");
}

log(labels());

function cases(value) {
    const out = [];

    switch(value) {
        case 1:
            out.push("one");
        default:
            out.push("default");
        case 2:
            out.push("two");
            break;
        case 3:
            out.push("three");
    }

    return out.join(",");
}

log(cases(1), cases(2), cases(3), cases(4));

function testOrder() {
    const out = [];

    function check(label, value) {
        out.push(label);

        return value;
    }

    switch(check("discriminant", 5)) {
        case check("a", 1):
            out.push("A");
            break;
        default:
            out.push("D");
        case check("b", 5):
            out.push("B");
    }

    switch(check("again", 9)) {
        case check("c", 1):
            out.push("C");
        default:
            out.push("D2");
        case check("d", 2):
            out.push("after default");
    }

    return out.join(",");
}

log(testOrder());

function finallyWins() {
    try {
        return "try";
    } finally {
        return "finally";
    }
}

log(finallyWins());

function finallyAfterThrow() {
    const out = [];

    try {
        try {
            throw new Error("inner");
        } finally {
            out.push("inner finally");
        }
    } catch(error) {
        out.push("caught " + error.message);
    } finally {
        out.push("outer finally");
    }

    return out.join("; ");
}

log(finallyAfterThrow());

function breakThroughFinally() {
    const out = [];

    for(let i = 0; i < 3; i++) {
        try {
            if(i === 1)
                break;

            out.push("body " + i);
        } finally {
            out.push("finally " + i);
        }
    }

    return out.join("; ");
}

log(breakThroughFinally());

function continueThroughFinally() {
    let count = 0;

    for(let i = 0; i < 3; i++) {
        try {
            continue;
        } finally {
            count++;
        }
    }

    return count;
}

log(continueThroughFinally());

function catchRethrow() {
    try {
        try {
            throw new TypeError("first");
        } catch(error) {
            throw new RangeError("second from " + error.name);
        }
    } catch(error) {
        return error.name + " / " + error.message;
    }
}

log(catchRethrow());

let n = 0;

do {
    n++;

    if(n === 2)
        continue;
} while(n < 4);

log(n);

// Each iteration has its own binding, and the update runs in the next one.
const closures = [];

for(let i = 0; i < 3; i++)
    closures.push(() => i);

log(closures.map((f) => f()));

const updates = [];

for(let i = 0; i < 3; i++, updates.push(() => i))
    ;

log(updates.map((f) => f()));

let w = 0;

while(true) {
    if(++w > 3)
        break;
}

log(w);
