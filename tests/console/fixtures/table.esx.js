// @module
// Console Standard §1.1.7 table: rows of objects and of primitives, a properties
// filter, Maps, Sets, data that is not tabular, and properties that are not a sequence.
import { recording } from './recorder.esx.js';

const console = recording();

console.table([{ a: 1, b: 'x' }, { b: 'y', c: true }]);
console.table(['apple', 'banana']);
console.table({ first: { name: 'Ann', age: 31 }, second: 7 });
console.table([{ a: 1, b: 2, c: 3 }], ['c', 'a']);
console.table(new Map([['k', 1], ['j', { x: 2 }]]));
console.table(new Set(['s', 't']));
console.table('not tabular');
console.table();
console.table([]);

try {
    console.table([{ a: 1 }], 5);
} catch(error) {
    log('properties 5 throws', error.name);
}
