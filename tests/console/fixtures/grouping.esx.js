// @module
// Console Standard §1.3 grouping: labels, nesting, multi-line messages inside a group,
// a group with no label, groupEnd on an empty stack, and clear() emptying the stack.
import { recording } from './recorder.esx.js';

// Stack frames differ by engine and machine, so the frames a trace prints are dropped.
const console = recording({ mask: (line) => /^\s+at /.test(line) ? null : line });

console.group('Outer %s', 'label');
console.log('inside outer');
console.groupCollapsed('Inner', 2);
console.warn('a warning', 'inside inner');
console.groupEnd();
console.log('back in outer');
console.group();
console.log('in an unlabeled group');
console.groupEnd();
console.groupEnd();
console.groupEnd();
console.log('top level');
console.group('again');
console.group('deeper');
console.clear();
console.log('after clear');
console.trace('traced %s', 'here');
