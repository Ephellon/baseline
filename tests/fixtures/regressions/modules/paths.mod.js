// One module under two spellings (module-paths), with an import() to call late.
export let counter = 0;

export function bump() {
    ++counter;
}

export function loadLater() {
    return import("./later.mod.js");
}
