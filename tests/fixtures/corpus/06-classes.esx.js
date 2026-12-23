// Corpus §6: classes — private fields, static members, accessors, inheritance, super.
class Animal {
    #name;
    #sound;
    static count = 0;

    constructor(name, sound) {
        this.#name  = name;
        this.#sound = sound;
        Animal.count++;
    }

    speak() {
        return `${this.#name} says ${this.#sound}`;
    }

    get label()     { return this.#name; }
    set label(v)    { this.#name = v; }

    static reset()  { Animal.count = 0; }
    static #secret  = 42;
    static getSecret() { return Animal.#secret; }
}

class Dog extends Animal {
    #tricks = [];

    constructor(name) {
        super(name, "woof");
    }

    learn(trick) {
        this.#tricks.push(trick);
        return this;
    }

    tricks() { return this.#tricks.join(", "); }
    speak()  { return super.speak() + "!"; }
}

const fido = new Dog("Fido");
fido.learn("sit").learn("shake");

log(fido.speak(), fido.tricks(), fido.label);
fido.label = "Rex";
log(fido.label, Animal.count, Animal.getSecret());
Animal.reset();
log(Animal.count, fido instanceof Animal, fido instanceof Dog);

// Methods and private fields are not enumerable, so nothing is listed.
var keys = [];

for(var k in fido)
    keys.push(k);

log(keys, Object.keys(Animal.prototype));

try {
    Animal("no new");
} catch(e) {
    log(e);
}
