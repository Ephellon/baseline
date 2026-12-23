// instanceof asks the target's Symbol.hasInstance first (§13.10.2), and
// otherwise walks the prototype chain; a non-object right side throws.
class Even {
    static [Symbol.hasInstance](value) {
        return typeof value === "number" && value % 2 === 0;
    }
}

class Plain {}

log(2 instanceof Even, 3 instanceof Even, new Plain() instanceof Plain, {} instanceof Plain);

const custom = { [Symbol.hasInstance]: (value) => value === "yes" };

log("yes" instanceof custom, "no" instanceof custom);

try {
    log({} instanceof 5);
} catch(error) {
    log("non-object", error.name);
}

try {
    log({} instanceof {});
} catch(error) {
    log("non-callable", error.name);
}
