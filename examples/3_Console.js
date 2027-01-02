// 3_Console.js: console.log and friends. cscript //nologo run.js examples\3_Console.js
// Windows Script Host has no console of its own; run.js loads the one in the
// console folder for any file that uses it.
console.log("Hello from console.log:", { name: "baseline", tags: ["es2025", "wsh"] }, 42n);
console.warn("A warning goes to standard error.");
console.table([{ fruit: "apple", count: 3 }, { fruit: "pear", count: 1 }]);

console.group("A group");
console.info("indented under it");
console.groupEnd();

console.time("loop");

let total = 0;

for(let n = 0; n < 1000; ++n)
    total += n;

console.timeEnd("loop");
console.assert(total === 499500, "the sum is wrong");
