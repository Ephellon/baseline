// DataView: every get and set method in both byte orders, the conversions on
// set, offsets and lengths, a view that tracks a resizable buffer, the getters,
// and the errors for indices past the end and for detached buffers.

const buffer = new ArrayBuffer(16)
    , view   = new DataView(buffer)
    , bytes  = () => Array.from(new Uint8Array(buffer)).join(' ');

view.setInt8(0, -1);
view.setUint8(1, 300);
view.setInt16(2, -2);
view.setUint16(4, 0xABCD, true);
view.setInt32(6, -3, true);
view.setUint32(10, 0x01020304);
log(bytes());
log(view.getInt8(0), view.getUint8(0), view.getUint8(1), view.getInt16(2), view.getInt16(2, true), view.getUint16(4), view.getUint16(4, true), view.getInt32(6, true), view.getUint32(10), view.getUint32(10, true));

// Floats are written as IEEE 754 in the order asked for.
view.setFloat64(0, Math.PI);
log(bytes().slice(0, 23), view.getFloat64(0) === Math.PI, view.getFloat64(0, true).toPrecision(5));
view.setFloat32(8, -0.15625, true);
view.setFloat16(12, 65504);
view.setFloat16(14, -0);
log(view.getFloat32(8, true), view.getUint32(8, true).toString(16), view.getFloat16(12), view.getUint16(12).toString(16), Object.is(view.getFloat16(14), -0), view.getUint16(14).toString(16));
view.setFloat64(0, NaN);
view.setFloat32(8, Infinity);
log(view.getFloat64(0), view.getUint16(0).toString(16), view.getFloat32(8), view.getUint32(8).toString(16));

// BigInts wrap modulo 2^64.
view.setBigInt64(0, BigInt(-2));
view.setBigUint64(8, BigInt('18446744073709551617'), true);
log(String(view.getBigInt64(0)), String(view.getBigUint64(0)), String(view.getBigInt64(8, true)), String(view.getBigUint64(8)));

// Offsets, lengths and the getters.
const middle = new DataView(buffer, 4, 8);

middle.setUint8(0, 42);
log(middle.byteOffset, middle.byteLength, middle.buffer === buffer, new Uint8Array(buffer)[4], new DataView(buffer, 16).byteLength, new DataView(buffer, 3).byteLength, Object.prototype.toString.call(middle));
log(view.getInt16.length, view.setInt16.length, DataView.length, typeof DataView.prototype.getUint8ClampedArray, middle.getUint8(7), view.setUint8(0, 1));

// A view over a resizable buffer without a length tracks it.
const resizable = new ArrayBuffer(4, { maxByteLength: 8 })
    , tracking  = new DataView(resizable, 2)
    , fixedSpan = new DataView(resizable, 0, 4);

resizable.resize(8);
log(tracking.byteLength, fixedSpan.byteLength);
resizable.resize(3);
log(tracking.byteLength);

const errors = [];

for(const action of [
    () => DataView(buffer)
    , () => new DataView({})
    , () => new DataView(buffer, 17)
    , () => new DataView(buffer, 8, 9)
    , () => view.getInt32(13)
    , () => view.setFloat64(9, 1)
    , () => view.getUint8(-1)
    , () => view.setBigInt64(0, 1)
    , () => view.setInt8(0, BigInt(1))
    , () => fixedSpan.byteLength
    , () => fixedSpan.getUint8(0)
    , () => DataView.prototype.getUint8.call(new Uint8Array(1), 0)
])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());

const doomed = new ArrayBuffer(4)
    , doomedView = new DataView(doomed);

doomed.transfer();

const late = [];

for(const action of [() => doomedView.byteLength, () => doomedView.byteOffset, () => doomedView.getInt8(0), () => new DataView(doomed)])
    try {
        action();
        late.push('none');
    } catch(error) {
        late.push(error.constructor.name);
    }

log(late.join(), doomedView.buffer === doomed);
