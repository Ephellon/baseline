// class X extends Object: the check for a valid prototype refused
// Object.prototype, which is not `instanceof Object`, and super() returned a
// plain object instead of the instance (R9).
class Plain extends Object {
    constructor(value) {
        super(99);
        this.value = value;
    }

    twice() {
        return this.value * 2;
    }
}

const made = new Plain(4);

log(made instanceof Plain, made instanceof Object, made.twice(), made.value, made.constructor === Plain);

class Bare extends Object {}

const bare = new Bare();

log(bare instanceof Bare, Object.keys(bare).length, typeof Bare);

class Child extends Plain {
    constructor() {
        super(5);
    }
}

log(new Child().twice(), new Child() instanceof Plain);
