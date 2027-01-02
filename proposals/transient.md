# Proposal: `transient`

**Status:** dropped (2027-01-01), in favor of [`volatile`](volatile.md), which takes its form: `const volatile safeGlobal = globalThis`. These are notes. **Kind:** a keyword borrowed from Java, written down so the idea is not lost.

## Summary

To serialize a value is to turn it into text, such as JSON, so it can be saved or printed. `const transient safeGlobal = globalThis;` would mean "this value can always be serialized": converting it to JSON never fails on a cycle, which is replaced, and never stops on a value JSON cannot hold. "Forced serializable", or forced non-circularity.

A cycle is an object that leads back to itself, through its properties: a parent whose child points back to the parent.

## Motivation

`JSON.stringify` throws a `TypeError` on the first cycle it meets, and most real objects have one: a parent that lists its children, each of which points back to it; a node of a doubly linked list; Node's global object, whose `global` names itself. Logging or saving such an object today needs a replacer, a function given to `JSON.stringify` to change what it writes, written by hand, every time.

## Examples

```javascript
const transient safeGlobal = globalThis;

JSON.stringify(safeGlobal);      // never throws: each cycle becomes "[Circular]"

const tree = { name: 'root', children: [] };

tree.children.push({ name: 'leaf', parent: tree });

const transient snapshot = tree;

JSON.stringify(snapshot);        // {"name":"root","children":[{"name":"leaf","parent":"[Circular]"}]}
```

## Vanilla equivalent

A replacer that tracks the objects above the one being written, and replaces any that comes back around:

```javascript
function acyclic(value) {
    const above = [];

    return JSON.parse(JSON.stringify(value, function(key, item) {
        if(typeof item !== 'object' || item === null)
            return item;

        // `this` is the object holding `item`; leave the ones that are done.
        while(above.length && above[above.length - 1] !== this)
            above.pop();

        if(above.includes(item))
            return '[Circular]';

        above.push(item);

        return item;
    }));
}

const snapshot = acyclic(tree);  // a plain copy, with each cycle replaced
```

Only a cycle is replaced: an object reached twice by different paths (a diamond, not a loop) is written each time, as `JSON.stringify` writes it.

## Restrictions

If it were built:

- on `const` only (`const transient name = value;`), with no line break between `transient` and the name, since `transient` is an ordinary name in ESX and in JScript (`const transient = 1;` declares a constant named `transient` today);
- one of two meanings, chosen once: the constant holds a cycle-free copy made at the declaration (the vanilla above), or it holds the object itself, marked, and `JSON.stringify` treats a marked object as the vanilla replacer does.

## Known issues

- **Java means the opposite.** In Java, a `transient` field is one that serialization *leaves out*. Readers from Java would take `const transient x` to mean "never serialize x", the reverse of what is proposed. That alone argues for another word, if this is ever built.
- **A copy goes stale.** If the constant holds a copy, it does not follow changes to the original. If it holds the original, marked, the mark has to survive being passed around, and it is invisible to code that receives the object.
- **Host objects.** Serializing `globalThis` under Windows Script Host reaches COM objects and JScript's own globals, whose reads can throw or return host values that JSON cannot express. Forced serializable would have to skip them too, and say so.
- **Lost information.** `"[Circular]"` cannot be told apart from a real string `"[Circular]"`, and the copy cannot be turned back into the original graph.

## Open questions

None until there is a reason to build it: the function above does it without syntax, and could ship as a helper beside [JSONL](jsonl.md).

## History

- **2027-01-01:** dropped, in favor of [`volatile`](volatile.md) (the user: "`transient` → `volatile` (`const volatile safeGlobal = globalThis`)"). Java's `transient` means the reverse of what this asked (see the known issues), so the form moved to `volatile`'s word.
