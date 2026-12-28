// binary-check.js
// Checks the runtime's binary data against Node's own: decoding every binary16
// bit pattern; random binary32 and binary64 bit patterns and values, both ways;
// the integer types at their conversion edges; random 64-bit patterns as
// BigInt64 and BigUint64; all in both byte orders, and with the bytes packed
// four to a slot and one to a slot (baseline.packedBytes). baseline.js runs in a
// vm context, where its DataView and typed arrays replace the engine's; Node's
// are the reference.
//
// Usage: node tests/tools/binary-check.js [rounds]   (rounds: 100000)

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const context = vm.createContext({});

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'baseline.js'), 'utf8'), context);

const KINDS  = ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float16Array', 'Float32Array', 'Float64Array'];
const ours   = vm.runInContext('({ DataView: DataView, ArrayBuffer: ArrayBuffer, BigInt: BigInt, baseline: baseline })', context);
const rounds = Number(process.argv[2] || 100000);
const theirs = new DataView(new ArrayBuffer(8));

let failures = 0, checks = 0, seed = 20261223;

const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const word   = () => Math.floor(random() * 65536) * 65536 + Math.floor(random() * 65536);

/*
 * report
 * Counts a check, and prints a failure (the first twenty in full).
 */
function report(ok, text) {
    checks++;

    if(!ok && failures++ < 20)
        console.log('FAIL  ' + text);
}

const same = (a, b) => Object.is(a, b);

/*
 * check
 * One pass over every case, with the runtime's buffers in the given layout.
 */
function check(packed) {
    const layout = packed ? 'packed' : 'raw';

    ours.baseline.packedBytes = packed;

    const view = new ours.DataView(new ours.ArrayBuffer(8));

    // Every binary16 pattern decodes as Node decodes it, in both byte orders.
    patterns: for(let bits = 0; bits < 65536; bits++)
        littles: for(const little of [false, true]) {
            view.setUint16(0, bits, little);
            theirs.setUint16(0, bits, little);
            report(same(view.getFloat16(0, little), theirs.getFloat16(0, little)), `${layout} getFloat16 of ${bits.toString(16)}`);
        }

    rounds: for(let round = 0; round < rounds; round++) {
        const little = random() < 0.5
            , high   = word()
            , low    = word();

        // binary32 and binary64 patterns decode alike.
        view.setUint32(0, high, little);
        theirs.setUint32(0, high, little);
        report(same(view.getFloat32(0, little), theirs.getFloat32(0, little)), `${layout} getFloat32 of ${high.toString(16)}`);

        view.setUint32(0, high, false);
        view.setUint32(4, low, false);
        theirs.setUint32(0, high, false);
        theirs.setUint32(4, low, false);
        report(same(view.getFloat64(0, little), theirs.getFloat64(0, little)), `${layout} getFloat64 of ${high.toString(16)} ${low.toString(16)}`);

        // The same doubles encode alike in each float format.
        const value = theirs.getFloat64(0, little);

        looping: for(const [set, get, size] of [['setFloat16', 'getUint16', 2], ['setFloat32', 'getUint32', 4], ['setFloat64', 'getUint32', 8]]) {
            view[set](0, value, little);
            theirs[set](0, value, little);

            const mine = size === 8 ? view.getUint32(0) + ':' + view.getUint32(4) : view[get](0);
            const real = size === 8 ? theirs.getUint32(0) + ':' + theirs.getUint32(4) : theirs[get](0);

            report(value !== value || mine === real, `${layout} ${set}(${value}): ${mine} vs ${real}`);
        }

        // 64-bit patterns as BigInts, and back.
        view.setUint32(0, high, false);
        view.setUint32(4, low, false);
        theirs.setUint32(0, high, false);
        theirs.setUint32(4, low, false);
        report(String(view.getBigInt64(0, little)) === String(theirs.getBigInt64(0, little)), `${layout} getBigInt64 of ${high.toString(16)} ${low.toString(16)}`);
        report(String(view.getBigUint64(0, little)) === String(theirs.getBigUint64(0, little)), `${layout} getBigUint64 of ${high.toString(16)} ${low.toString(16)}`);

        const big = theirs.getBigInt64(0, false) * BigInt(1 + Math.floor(random() * 4));

        view.setBigInt64(0, ours.BigInt(String(big)), little);
        theirs.setBigInt64(0, big, little);
        report(view.getUint32(0) === theirs.getUint32(0) && view.getUint32(4) === theirs.getUint32(4), `${layout} setBigInt64(${big})`);
    }

    // The integer types at their conversion edges, through the typed arrays.
    const edges = [0, -0, 1, -1, 0.5, 1.5, 2.5, -1.5, 127, 128, 255, 256, 32767, 32768, 65535, 65536, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, 2 ** 32, 2 ** 32 + 1, 2 ** 53, -(2 ** 53), 1e21, -1e21, NaN, Infinity, -Infinity, 254.5, 255.5, 3.4e38, 1e-40, 65520, 6e-8];

    names: for(const name of KINDS) {
        const Ours = vm.runInContext(name, context)
            , Theirs = globalThis[name]
            , mine = new Ours(edges.length)
            , real = Theirs.from(edges);

        mine.set(edges);

        edges: for(let position = 0; position < edges.length; position++)
            report(same(mine.at(position), real[position]), `${layout} ${name} of ${edges[position]}: ${mine.at(position)} vs ${real[position]}`);
    }
}

check(true);
check(false);

console.log(failures ? `${failures} failures in ${checks} checks` : `every check passes (${checks} checks)`);
process.exitCode = failures ? 1 : 0;
