// A function declared after a const is hoisted, so it can run before the
// const is initialized: its read must throw (TDZ), not see a placeholder.
// Function declarations nested in function bodies must also be kept at all.
function early() {
    try {
        return read();
    } catch(error) {
        return error.name;
    } finally {
        // (the const below is still uninitialized here)
    }

    const value = "initialized";

    function read() {
        return value;
    }
}

log(early());

function late() {
    const value = "initialized";

    function read() {
        return value;
    }

    return read();
}

log(late());

function nested() {
    function outer() {
        function inner() {
            return "inner";
        }

        return inner();
    }

    return outer();
}

log(nested());

class WithStatic {
    static {
        function helper() {
            return "static helper";
        }

        WithStatic.value = helper();
    }
}

log(WithStatic.value);
