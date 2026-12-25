// new.target in a superclass's constructor, reached through super(), is the
// class being made. Compiled code gave undefined, since the instance's
// constructor was not the function running (R9).
const seen = [];

class Shape {
    constructor() {
        if(new.target === Shape)
            throw new TypeError('Shape is abstract');

        seen.push('Shape sees ' + new.target.name);
    }
}

class Polygon extends Shape {
    constructor() {
        super();
        seen.push('Polygon sees ' + new.target.name);
    }
}

class Square extends Polygon {}

class Circle extends Shape {
    constructor(radius) {
        super();
        this.radius = radius;
    }
}

new Square();
log(seen.join(', '));

seen.length = 0;
log(new Circle(2).radius, seen.join(', '));

try {
    new Shape();
} catch(error) {
    log(error.name, error.message);
}

// A plain call of a constructor function with an instance of it is no new.
function Plain() {
    return new.target === undefined ? 'called' : 'constructed';
}

log(Plain(), new Plain() instanceof Plain);
