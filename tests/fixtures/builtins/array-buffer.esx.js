// ArrayBuffer and SharedArrayBuffer: construction and the resizable option,
// the getters, slice through the species constructor, resize with views over
// the buffer following it (a length-tracking view grows and shrinks, a fixed
// one goes out of bounds and comes back), transfer and detaching, grow.

const fixed = new ArrayBuffer(8)
    , resizable = new ArrayBuffer(4, { maxByteLength: 12 });

log(fixed.byteLength, fixed.maxByteLength, fixed.resizable, fixed.detached, resizable.byteLength, resizable.maxByteLength, resizable.resizable);
log(Object.prototype.toString.call(fixed), ArrayBuffer.isView(fixed), ArrayBuffer.isView(new Uint8Array(1)), ArrayBuffer.isView(new DataView(fixed)), ArrayBuffer.isView({}), ArrayBuffer[Symbol.species] === ArrayBuffer);
log(new ArrayBuffer().byteLength, new ArrayBuffer(2.9).byteLength, new ArrayBuffer('3').byteLength, new ArrayBuffer(1, {}).resizable, new ArrayBuffer(1, { maxByteLength: undefined }).resizable);

// slice copies, clamps and accepts negative positions.
const bytes = new Uint8Array(fixed);

bytes.set([1, 2, 3, 4, 5, 6, 7, 8]);
log(Array.from(new Uint8Array(fixed.slice(2, 5))).join(), Array.from(new Uint8Array(fixed.slice(-3))).join(), fixed.slice(5, 2).byteLength, fixed.slice().byteLength, resizable.slice().resizable);

// A subclass is made by the species constructor.
class Tagged extends ArrayBuffer {
    static get [Symbol.species]() { return Tagged; }
}

log(new Tagged(4).slice(1) instanceof Tagged, new Tagged(4).slice(1).byteLength);

// resize: a length-tracking view follows the buffer; a fixed-length view goes
// out of bounds while the buffer is too short for it, and comes back.
const tracking = new Uint16Array(resizable)
    , pinned   = new Uint8Array(resizable, 1, 2)
    , offset   = new Uint8Array(resizable, 2);

tracking[1] = 0x0201;
log(tracking.length, pinned.length, offset.length, pinned[1]);
resizable.resize(10);
log(tracking.length, offset.length, tracking.byteLength, 4 in tracking, tracking[4], resizable.byteLength);
resizable.resize(1);
log(tracking.length, pinned.length, pinned.byteOffset, pinned.byteLength, offset.length, 0 in pinned, pinned[0]);
resizable.resize(6);
log(tracking.length, pinned.length, Array.from(pinned).join(), Array.from(new Uint8Array(resizable)).join());

// transfer moves the bytes into a new buffer and detaches the old one.
const source = new ArrayBuffer(4, { maxByteLength: 8 })
    , view   = new Uint8Array(source);

view.set([9, 8, 7, 6]);

const moved = source.transfer(6);

log(source.detached, source.byteLength, source.maxByteLength, view.length, view.byteOffset, 0 in view, view[0]);
log(moved.byteLength, moved.resizable, moved.maxByteLength, Array.from(new Uint8Array(moved)).join());

const shrunk = moved.transferToFixedLength(2);

log(shrunk.byteLength, shrunk.resizable, Array.from(new Uint8Array(shrunk)).join(), moved.detached, new ArrayBuffer(3).transfer().byteLength);

// SharedArrayBuffer grows and never shrinks.
const shared = new SharedArrayBuffer(2, { maxByteLength: 6 })
    , sharedView = new Int8Array(shared);

log(shared.byteLength, shared.growable, shared.maxByteLength, new SharedArrayBuffer(3).growable, new SharedArrayBuffer(3).maxByteLength, Object.prototype.toString.call(shared));
shared.grow(5);
log(shared.byteLength, sharedView.length, Array.from(new Int8Array(shared.slice(1, 4))).join(), SharedArrayBuffer[Symbol.species] === SharedArrayBuffer, shared.slice(1) instanceof SharedArrayBuffer);

const errors = [];

for(const action of [
    () => ArrayBuffer(1)
    , () => new ArrayBuffer(-1)
    , () => new ArrayBuffer(4, { maxByteLength: 2 })
    , () => fixed.resize(4)
    , () => resizable.resize(13)
    , () => source.resize(1)
    , () => source.slice()
    , () => source.transfer()
    , () => shared.grow(4)
    , () => shared.grow(7)
    , () => new SharedArrayBuffer(3).grow(4)
    , () => Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength').get.call(shared)
    , () => Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, 'byteLength').get.call(fixed)
    , () => ArrayBuffer.prototype.slice.call(shared)
])
    try {
        action();
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join());
