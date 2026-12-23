// A class with a private field and an accessor pair.
// The Nov 26 build did not finish compiling this within 60 seconds.
class A {
    #x = 1;

    get x() {
        return this.#x;
    }

    set x(v) {
        this.#x = v * 10;
    }
}

var a = new A();

log(a.x);
a.x = 2;
log(a.x);
log(Object.keys(a));
