// Reference for 43-enum.esx.js in standard JS: each enum is the const it compiles to, made
// by the vanilla helper of proposals/enum.md, with its values worked out.
function enumOf(members) {
    Object.defineProperty(members, Symbol.iterator, {
        value: function* entries() {
            for(const name of Object.keys(this))
                yield [name, this[name]];
        },
    });

    return Object.freeze(members);
}

const Direction = enumOf({ __proto__: null, Up: 0, Down: 1, Left: 2, Right: 3, INVALID: -1 });
const HTTPStatusCode = enumOf({ __proto__: null, Success: 200, NotFound: 404, ServerError: 500 });
const LogLevel = enumOf({ __proto__: null, Error: "ERROR", Warn: "WARN", Info: "INFO" });
const Flag = enumOf({ __proto__: null, Read: 1, Write: 2, Execute: 4, ReadWrite: 3, All: 7, Kilo: 1024, Inverse: -2, Half: 0.5, Zero: -0, Huge: Infinity });
const Switch = enumOf({ __proto__: null, On: true, Off: false, Default: true });
const Empty = enumOf({ __proto__: null });

log(Direction.Up, Direction.Left, Direction.INVALID, HTTPStatusCode.NotFound);
log(Flag.ReadWrite, Flag.All, Flag.Kilo, Flag.Inverse, Flag.Half, Object.is(Flag.Zero, -0), Flag.Huge);
log(Switch.Default, Switch.Off);
log(Object.keys(Direction).join(), JSON.stringify(LogLevel), Object.keys(Empty).length);

for(const [name, level] of LogLevel)
    log(name, level);

log([...Flag].map(([name]) => name).join(), Array.from(Switch, ([name, value]) => name + '=' + value).join());
log(Object.isFrozen(Direction), Object.getPrototypeOf(Direction), typeof Direction);

function move(direction) {
    switch(direction) {
        case Direction.Up:
            return 'up';

        case Direction.Down:
            return 'down';
    }

    return 'other';
}

log(move(Direction.Down), move(Direction.Right), move(0));

{
    const Direction = enumOf({ __proto__: null, North: "N" });

    log(Direction.North);
}

log(Direction.Up);

function early() {
    return Late.A;
}

try {
    early();
} catch(error) {
    log('before its declaration:', error.name);
}

const Late = enumOf({ __proto__: null, A: "late" });

log(early());

try {
    Direction = 1;
} catch(error) {
    log('assigned:', error.name);
}
