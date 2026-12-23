// Corpus §9: shorthand properties, computed keys, method shorthand, accessors.
const key   = "dynamic";
const prop1 = 1
    , prop2 = 2;

const shortObj = {
    prop1,
    prop2,
    [key]: true,
    [`${key}2`]: false,
    [`${key}_${prop1}`]: prop1 + prop2,

    greet(name) {
        return `hello ${name}`;
    },

    // A later computed key replaces the earlier one.
    [key](v) {
        return v * 2;
    },

    get computed()  { return this[key]; },
    set computed(v) { this[key] = v; }
};

log(shortObj.prop1, shortObj.prop2, shortObj.dynamic2, shortObj.dynamic_1);
log(typeof shortObj.dynamic, shortObj.dynamic(21), shortObj.greet("you"));
log(typeof shortObj.computed);
shortObj.computed = "changed";
log(shortObj.dynamic, shortObj.computed);
