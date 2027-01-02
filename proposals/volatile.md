# Proposal: `volatile`

**Status:** notes only; nothing is planned. **Kind:** a keyword inspired by Java, written down so the idea is not lost.

## Summary

A global is a value every script in the process can see: a property of the global object, `globalThis`. `export volatile name = "Steve"` would set the global `globalThis.name` to `"Steve"`, expect other code to change it, and never watch it: every read of `name` reads the global as it is now, and every write writes it, with no getter or setter (a function that runs on each read or write) in between. In Java, a `volatile` field is never kept in a copy, so every thread sees its latest value; here, every script does.

## Motivation

Windows Script Host scripts share one global object: a host, another script loaded into the process, or code outside JavaScript sets a value that a module wants to read. A module's top-level variables are its own, not globals, so it reads `globalThis.name` by hand every time, or copies the value once and misses later changes.

## Examples

```javascript
// settings.esx.js
export volatile name = "Steve";      // globalThis.name = "Steve"

export function greet() {
    return 'Hello, ' + name;         // reads globalThis.name now, not when the module loaded
}

// Another script, or native code, later:
globalThis.name = 'Ada';

greet();                             // 'Hello, Ada'
```

## Vanilla equivalent

Every use of the name becomes a use of the global:

```javascript
// settings.esx.js
globalThis.name = "Steve";

export function greet() {
    return 'Hello, ' + globalThis.name;
}
```

An importer reads it the same way. ESX has no export that stands for a property of another object, so `import { name } from './settings.esx.js'` would need the module to export an accessor instead:

```javascript
export function nameNow() {
    return globalThis.name;
}
```

## Restrictions

If it were built:

- at the top level of a Module or Script only, as `volatile name = value` or `export volatile name = value`;
- no line break between `volatile` and the name, since `volatile` is an ordinary name in ESX and in JScript;
- the name must be a valid global property name, and the initializer runs when the declaration runs, as for `let`.

## Known issues

- **"Do not watch" and exports pull apart.** baseline's exports are accessors already (`docs/CONTRACT.md` D18), so an exported volatile name is read through a getter after all, if not one the author wrote. An unexported one can be read directly.
- **Scripts already work this way.** A compiled Script's top-level declarations are global variables (`docs/CONTRACT.md` D22), and `"use globals"` makes them properties of the global object even where a host runs the code inside a function. The proposal adds something only to Modules.
- **Hidden globals.** A module that writes globals is one whose effects reach past its imports, which is what modules exist to prevent. A name like `name` can collide with a host's own global, or with another script's.
- **Java's word.** `volatile` in Java is about memory visibility between threads, which JScript does not have. The borrowed part, "always read the latest value", fits; "force into the top-most global scope" is new, and a reader would have to learn it.

## From `transient`

[`transient`](transient.md) was dropped in favor of this word (2027-01-01), with its form: `const volatile safeGlobal = globalThis;`, a constant declared `volatile`. As `transient`, it meant a value that can always be serialized: `JSON.stringify` never fails on a cycle, which is replaced. Here `volatile` already means a name that reads the global as it is now, and is never watched. Which of the two a `const volatile` means, or both, waits until this is picked up.

## Open questions

None until there is a reason to build it: `globalThis.name` does it today. When it is picked up, the first is what `const volatile safeGlobal = globalThis` means (above).

## History

- **2027-01-01:** [`transient`](transient.md) was dropped in favor of this word, which took its `const volatile` form.
