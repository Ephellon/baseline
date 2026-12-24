// @module
// Console Standard §2.2 Formatter: each specifier's conversion, leftovers, missing
// arguments, "%%", a first argument that is not a string, and substituted text that
// is not scanned again.
import { recording } from './recorder.esx.js';

const console = recording();

console.log('%s and %s', 'one', 2);
console.log('%s', Symbol('tag'));
console.log('%s', { a: 1 });
console.log('%d / %i / %f', '42.9px', -7.5, '3.25e1');
console.log('%d %f', Symbol('x'), Symbol('y'));
console.log('%d', 10n);
console.log('%o', { a: { b: { c: { d: { e: 1 } } } } });
console.log('%O', { a: { b: { c: { d: { e: 1 } } } } });
console.log('%c styled %c plain', 'color: red', '');
console.log('100%% sure, %s', 'yes');
console.log('100%%');
console.log('%s %s', 'only one');
console.log('%s', 'extra', 'args', 3);
console.log('%s', '%d', 5);
console.log('%x stays, %s', 'used');
console.log(5, '%s', 'not formatted');
console.log('one string');
console.log();
console.log('', '');
