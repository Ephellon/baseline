// Imported by 34-modules: a live counter and a default export.
export let count = 0;

export function increment() {
    count++;
}

export const double = (n) => n * 2;

export default { name: "counter", version: 1 };

log("counter evaluated");
