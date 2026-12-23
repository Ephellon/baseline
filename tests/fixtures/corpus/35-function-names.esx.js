// Function names (SetFunctionName, §10.2.9): declarations and expressions, and
// NamedEvaluation through bindings, assignments, defaults and properties;
// methods, accessors, classes, private methods, Symbol keys; and the Error
// subclass idiom that reads this.constructor.name.
function declared() {}
const arrow = () => {};
let expression = function() {};
const named = function inner() {};
var assigned;

assigned = () => {};

let logical;

logical ||= function() {};

const { defaulted = () => {} } = {};

function withDefault(parameter = () => {}) {
    return parameter.name;
}

log(declared.name, arrow.name, expression.name, named.name, assigned.name, logical.name, defaulted.name, withDefault());

const described = Symbol("described");
const object = {
    method() {},
    property: function() {},
    arrowProperty: () => {},
    "quoted key": () => {},
    [`computed${1}`]: () => {},
    get accessor() {
        return 1;
    },
    set accessor(value) {},
    [Symbol.iterator]: function() {},
    [described]() {}
};
const accessor = Object.getOwnPropertyDescriptor(object, "accessor");

log(object.method.name, object.property.name, object.arrowProperty.name, object["quoted key"].name, object.computed1.name);
log(accessor.get.name, accessor.set.name, object[Symbol.iterator].name, object[described].name);

class Shape {
    static create() {}

    area() {}

    get size() {
        return 0;
    }

    #secret() {}

    static field = () => {};

    instanceField = function() {};

    reveal() {
        return this.#secret.name;
    }
}

const ShapeExpression = class {};
const NamedExpression = class Inner {};

log(Shape.name, Shape.create.name, Shape.prototype.area.name, new Shape().reveal(), Shape.field.name, new Shape().instanceField.name);
log(ShapeExpression.name, NamedExpression.name);
log(Object.getOwnPropertyDescriptor(Shape.prototype, "size").get.name);

class ValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = this.constructor.name;
    }
}

try {
    throw new ValidationError("bad");
} catch(error) {
    log(error.name, error instanceof ValidationError, error instanceof Error);
}

// `name` is not enumerable.
const keys = [];

for(const key in declared)
    keys.push(key);

log(keys.length);
