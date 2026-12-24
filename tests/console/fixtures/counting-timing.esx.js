// @module
// Console Standard §1.2 counting and §1.4 timing, with warnings for missing and
// duplicate timers and counters. Durations are masked; duration() is checked directly.
import { recording } from './recorder.esx.js';
import { duration } from '../../../console/console.esx.js';

const console = recording({ mask: (line) => line.replace(/\d+\.\d{3}ms/, '#ms') });

console.count();
console.count();
console.count('apples');
console.count(undefined);
console.count(null);
console.countReset();
console.count();
console.countReset('pears');

try {
    console.count(Symbol('no'));
} catch(error) {
    log('count(Symbol) throws', error.name);
}

console.time();
console.time();
console.timeLog('default', 'step', { n: 1 });
console.timeEnd();
console.timeEnd();
console.timeLog('never');
console.time('a');
console.timeEnd('a');

log(duration(0), duration(0.5), duration(12.3456), duration(999.9996));
log(duration(1000), duration(1234.5), duration(59999.4));
log(duration(60000), duration(62345), duration(3599999));
log(duration(3600000), duration(3723456));
