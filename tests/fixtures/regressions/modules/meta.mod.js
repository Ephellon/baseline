// A module whose import.meta is read as it is evaluated, and again by a function
// called after it has finished.
export const early = import.meta;

export function meta() {
    return import.meta;
}
