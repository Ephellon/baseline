// enum declarations (GRAMMAR.md §6.9). 43-enum.ref.js is the reference: there, each enum
// is the const it compiles to, made by the vanilla helper of proposals/enum.md. Members
// with no value are numbered from 0; valued ones are of one kind, and may name earlier
// members; the object has a null prototype, is frozen, and gives [name, value] pairs
// in the order written; an enum is a const of its block.
enum Direction {
    Up,
    Down,
    Left,
    Right,
    INVALID = -1,
}

enum HTTPStatusCode { Success = 200, NotFound = 404, ServerError = 500 }

enum LogLevel {
    Error = "ERROR",
    Warn = 'WARN',
    Info = "INFO",
}

enum Flag {
    Read = 1 << 0,
    Write = 1 << 1,
    Execute = 1 << 2,
    ReadWrite = Read | Write,
    All = (ReadWrite | Execute),
    Kilo = 2 ** 10,
    Inverse = ~Read,
    Half = 1 / 2,
    Zero = -(0),
    Huge = Infinity,
}

enum Switch { On = true, Off = false, Default = On }

enum Empty {}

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
    enum Direction { North = "N" }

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

enum Late { A = "late" }

log(early());

try {
    Direction = 1;
} catch(error) {
    log('assigned:', error.name);
}
