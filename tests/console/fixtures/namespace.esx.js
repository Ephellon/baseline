// @module
// Console Standard §1 the console namespace object: its prototype chain, its
// operations, their names and lengths, its class string, detached calls, dir() and
// the console installed on the global object.
import { recording } from './recorder.esx.js';
import { bufferSink, createConsole } from '../../../console/console.esx.js';

const console = recording()
    , proto   = Object.getPrototypeOf(console);

log('prototype is not Object.prototype', proto !== Object.prototype);
log('prototype inherits Object.prototype', Object.getPrototypeOf(proto) === Object.prototype);
log('prototype is empty', Object.getOwnPropertyNames(proto).length);
log('operations', Object.keys(console).sort().join(' '));
log('names', Object.keys(console).every((key) => console[key].name === key));
log('lengths', Object.keys(console).map((key) => console[key].length).join(''));
log('class string', Object.prototype.toString.call(console));

const descriptor = Object.getOwnPropertyDescriptor(console, 'log');

log('log descriptor', descriptor.writable, descriptor.enumerable, descriptor.configurable);

const detached = console.log;

detached('detached call works');
console.dir({ a: { b: { c: { d: 1 } } } }, { depth: 0 });
console.dir('a string');

try {
    console.dir(1, 2);
} catch(error) {
    log('dir(1, 2) throws', error.name);
}

const buffer = bufferSink(2)
    , kept   = createConsole(buffer);

kept.log('one');
kept.warn('two');
kept.error('three');
log('buffer', buffer.messages.map((message) => message.level + ':' + message.text.split('\n').join('/')).join(' '));
log('installed', typeof globalThis.console.log, typeof globalThis.console.table);
