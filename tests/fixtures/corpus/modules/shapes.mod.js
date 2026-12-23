// Imported by 34-modules: its import is hoisted, so constants runs first.
export const square = (n) => n * n;

export function circle(r) {
    return PI * r * r;
}

import { PI } from "./constants.mod.js";

log("shapes evaluated");
