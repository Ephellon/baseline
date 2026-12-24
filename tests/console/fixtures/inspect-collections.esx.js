// @module
// The inspector on arrays (holes, extra properties, long ones), typed arrays (hex
// bytes, negatives, wide elements, floats, all zeros), buffers, Maps, Sets and weak
// collections.
import { inspect } from '../../../console/inspect.esx.js';

const holes = [1, , , 4];

holes.extra = 'x';
log(inspect(holes));
log(inspect([, 1]));
log(inspect(Array.from({ length: 13 }, (value, index) => index)));
log(inspect([[1, [2, [3, [4]]]]]));
log(inspect(new Uint8Array([0, 127, 255])));
log(inspect(new Int8Array([-1, -128, 5])));
log(inspect(new Uint16Array([0xABCD, 1])));
log(inspect(new Int32Array([-2, 0x12345678])));
// Baseline throws on BigInt arithmetic (its CONTRACT D5), so it cannot fill a BigInt64Array.
try {
    log(inspect(new BigInt64Array([-1n, 255n])));
} catch(error) {
    log('BigInt64Array', error.name);
}
log(inspect(new Float64Array([1.5, -0, NaN])));
log(inspect(new Uint8Array(1024)));
log(inspect(new Uint8Array(0)));
log(inspect(new Uint8Array(20).map((value, index) => index)));
log(inspect(new Uint8Array([1, 2, 3]).buffer));
log(inspect(new DataView(new ArrayBuffer(8), 2)));
log(inspect(new Map([['a', 1], [{ k: true }, [2]]])));
log(inspect(new Set(['x', 1, null])));
log(inspect(new Map(Array.from({ length: 12 }, (value, index) => [index, index * index]))));
log(inspect(new WeakMap()), inspect(new WeakSet()));
