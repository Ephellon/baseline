// @module
// Console Standard §1.1: the logging functions' levels and looks, and assert's message
// rules (§1.1.1).
import { recording } from './recorder.esx.js';

const console = recording();

console.log('log', 1);
console.info('info', 2);
console.debug('debug', 3);
console.warn('careful:', { level: 'warn' });
console.error('broken', 4);
console.assert(true, 'not printed');
console.assert(1, 'not printed either');
console.assert(false);
console.assert();
console.assert(0, 'with a message %s', 'formatted');
console.assert('', { not: 'a string' });
console.dirxml('x', { y: 1 });

const colored = recording({ colors: true });

colored.warn('yellow text', 1, 'more');
colored.error('red %s', 'formatted');
colored.log('%cbold', 'font-weight: bold; color: #ff8800');
