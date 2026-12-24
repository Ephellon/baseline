// tour.js: a quick look at what works. cscript //nologo run.js examples\tour.js

// Windows Script Host has no console; WScript.Echo prints a line.
const log = (...values) => WScript.Echo(values.join(" "));

// Classes, with private fields and getters.
class Counter {
    #count = 0;

    increment() {
        return ++this.#count;
    }

    get value() {
        return this.#count;
    }
}

const counter = new Counter();

counter.increment();
log("class:", counter.increment(), counter.value);

// Destructuring, spread, optional chaining and ??.
const { a, ...rest } = { a: 1, b: 2, c: 3 };

log("destructuring:", a, JSON.stringify(rest));
log("optional chaining:", rest?.missing?.deep ?? "nothing there");

// The newer built-ins: Map, Set, array and string methods.
log("Map and Set:", new Map([["x", 1]]).get("x"), new Set([1, 1, 2]).size);
log("arrays:", [[1, 2], [3]].flat().includes(3), [5, 1, 4].toSorted().join(), Object.groupBy([1, 2, 3], (n) => n % 2 ? "odd" : "even").odd.join());
log("strings:", "7".padStart(3, "0"), "a-b-c".replaceAll("-", "+"), "abc".at(-1));

// Windows objects work as they always did. Their collections are not iterable,
// so a small generator turns one into something for...of and spread accept.
function* each(collection) {
    for(const items = new Enumerator(collection); !items.atEnd(); items.moveNext())
        yield items.item();
}

const files = new ActiveXObject("Scripting.FileSystemObject");

log("files here:", [...each(files.GetFolder(".").Files)].map((file) => file.Name).join(", "));

// The pipe operator, one of baseline's extras: % is the value so far.
log("pipe:", [1, 2, 3] |> %.map((n) => n * 10) |> %.join("/"));

// Promises, async functions and timers. They run after the rest of the file,
// when run.js calls baseline.drain().
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function later() {
    await wait(100);
    log("async: finished after the timer");
}

later();
log("async: started");
