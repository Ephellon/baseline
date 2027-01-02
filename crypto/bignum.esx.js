// bignum.esx.js
// Whole numbers of any size, for crypto.subtle's public-key algorithms, as arrays of
// 26-bit limbs, the least significant first: the four operations, with Knuth's
// algorithm D for division (The Art of Computer Programming, vol. 2, §4.3.1), an
// inverse modulo any number, and Montgomery's multiplication ("Modular
// Multiplication Without Trial Division", 1985) in the form Koç, Acar and Kaliski
// call CIOS ("Analyzing and Comparing Montgomery Multiplication Algorithms", 1996),
// for powers modulo an odd number.
//
// A limb is below 2^26, so a product of two, with two more limbs added, stays below
// 2^53, where a Number holds every whole number exactly. The carry out of such a sum
// is its bits above the 26th, which `* 2^-26 | 0` takes without a call to
// Math.floor, about a third faster in JScript. A number's array has no zero limb at
// its top, and zero is the empty array. The Montgomery functions work on arrays of
// one fixed length instead, a limb for each of the modulus's, holding values below
// it.
//
// The code works on numbers only, so baseline's assists can go: compiled, it then
// runs at JScript's own speed. None of it runs in constant time: how long an
// operation takes depends on its values.
"ban assists";

// A limb's width in bits, 2^26 and 2^-26.
const BITS    = 26;
const BASE    = 67108864;
const INVERSE = 1 / 67108864;

// POWERS[n] is 2^n, for n below 34.
const POWERS = [];

powers: for(let bits = 0, power = 1; bits < 34; ++bits, power *= 2)
    POWERS.push(power);

/**
 * Drops the zero limbs at a number's top.
 *
 * @param {number[]} limbs - changed
 * @returns {number[]} the same array
 */
function trim(limbs /*:number[]*/) /*:number[]*/ {
    let length = limbs.length;

    zeros: while(length > 0 && limbs[length - 1] === 0)
        --length;

    limbs.length = length;

    return limbs;
}

/**
 * A number's limbs in an array of a given length, zeros filling the top.
 *
 * @param {number[]} limbs
 * @param {number} length - at least the number's
 * @returns {number[]} a new array
 */
export function padded(limbs /*:number[]*/, length /*:number*/) /*:number[]*/ {
    const out = new Array(length);

    copying: for(let index = 0; index < length; ++index)
        out[index] = index < limbs.length ? limbs[index] : 0;

    return out;
}

/**
 * The number some big-endian bytes hold, as the bytes of an unsigned integer (RFC 8017
 * §4.2's OS2IP).
 *
 * @param {number[]} bytes
 * @returns {number[]}
 */
export function fromBytes(bytes /*:number[]*/) /*:number[]*/ {
    const limbs = [];

    let value  = 0
        , bits = 0;

    reading: for(let index = bytes.length - 1; index >= 0; --index) {
        value += bytes[index] * POWERS[bits];
        bits  += 8;

        if(bits >= BITS) {
            const low = value % BASE;

            limbs.push(low);
            value = (value - low) * INVERSE;
            bits -= BITS;
        }
    } // :reading

    if(value !== 0)
        limbs.push(value);

    return trim(limbs);
}

/**
 * A number as `length` big-endian bytes, zeros first (RFC 8017 §4.1's I2OSP), or null
 * when it needs more.
 *
 * @param {number[]} limbs
 * @param {number} length
 * @returns {?number[]}
 */
export function toBytes(limbs /*:number[]*/, length /*:number*/) /*:?number[]*/ {
    if(bitLength(limbs) > length * 8)
        return null;

    const bytes = new Array(length);

    let at     = length
        , value = 0
        , bits  = 0;

    limbs: for(let index = 0; index < limbs.length; ++index) {
        value += limbs[index] * POWERS[bits];
        bits  += BITS;

        // A top limb's high bytes may be zeros past the length.
        writing: while(bits >= 8 && at > 0) {
            const low = value % 256;

            bytes[--at] = low;
            value = (value - low) / 256;
            bits -= 8;
        }
    } // :limbs

    if(value !== 0)
        bytes[--at] = value;

    filling: while(at > 0)
        bytes[--at] = 0;

    return bytes;
}

/**
 * A Number's value as limbs: a whole number from 0 to 2^53 - 1.
 *
 * @param {number} number
 * @returns {number[]}
 */
export function fromNumber(number /*:number*/) /*:number[]*/ {
    const limbs = [];

    splitting: while(number > 0) {
        const low = number % BASE;

        limbs.push(low);
        number = (number - low) * INVERSE;
    }

    return limbs;
}

/**
 * How many bits a number takes: 0 for zero.
 *
 * @param {number[]} limbs
 * @returns {number}
 */
export function bitLength(limbs /*:number[]*/) /*:number*/ {
    if(limbs.length === 0)
        return 0;

    let top    = limbs[limbs.length - 1]
        , bits = 0;

    counting: while(top > 0) {
        ++bits;
        top >>>= 1;
    }

    return (limbs.length - 1) * BITS + bits;
}

/**
 * Whether a bit of a number is 1, counting from the least significant, 0.
 *
 * @param {number[]} limbs
 * @param {number} bit
 * @returns {boolean}
 */
export function testBit(limbs /*:number[]*/, bit /*:number*/) /*:boolean*/ {
    const limb = bit / BITS | 0;

    return limb < limbs.length && (limbs[limb] >>> bit - limb * BITS & 1) === 1;
}

/**
 * -1, 0 or 1, as a is below, equal to or above b.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
export function compare(a /*:number[]*/, b /*:number[]*/) /*:number*/ {
    if(a.length !== b.length)
        return a.length < b.length ? -1 : 1;

    limbs: for(let index = a.length - 1; index >= 0; --index)
        if(a[index] !== b[index])
            return a[index] < b[index] ? -1 : 1;

    return 0;
}

/**
 * a + b.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function add(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    const length = a.length > b.length ? a.length : b.length
        , out    = new Array(length);

    let carry = 0;

    limbs: for(let index = 0; index < length; ++index) {
        const sum = (index < a.length ? a[index] : 0) + (index < b.length ? b[index] : 0) + carry;

        carry      = sum >= BASE ? 1 : 0;
        out[index] = sum - carry * BASE;
    }

    if(carry !== 0)
        out.push(carry);

    return out;
}

/**
 * a - b, for a at least b.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function subtract(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    const out = new Array(a.length);

    let borrow = 0;

    limbs: for(let index = 0; index < a.length; ++index) {
        const difference = a[index] - (index < b.length ? b[index] : 0) - borrow;

        borrow     = difference < 0 ? 1 : 0;
        out[index] = difference + borrow * BASE;
    }

    return trim(out);
}

/**
 * a × b, by rows.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function multiply(a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    if(a.length === 0 || b.length === 0)
        return [];

    const out = new Array(a.length + b.length);

    zeroing: for(let index = 0; index < out.length; ++index)
        out[index] = 0;

    rows: for(let row = 0; row < a.length; ++row) {
        const factor = a[row];

        if(factor === 0)
            continue rows;

        let carry = 0;

        columns: for(let column = 0; column < b.length; ++column) {
            const sum = out[row + column] + factor * b[column] + carry;

            carry = sum * INVERSE | 0;
            out[row + column] = sum - carry * BASE;
        }

        out[row + b.length] = carry;
    } // :rows

    return trim(out);
}

/**
 * a × 2^count.
 *
 * @param {number[]} limbs
 * @param {number} count
 * @returns {number[]}
 */
export function shiftLeft(limbs /*:number[]*/, count /*:number*/) /*:number[]*/ {
    if(limbs.length === 0)
        return [];

    const whole = count / BITS | 0
        , bits  = count - whole * BITS
        , out   = [];

    zeros: for(let index = 0; index < whole; ++index)
        out.push(0);

    let carry = 0;

    limbs: for(let index = 0; index < limbs.length; ++index) {
        const value = limbs[index] * POWERS[bits] + carry
            , high  = value * INVERSE | 0;

        out.push(value - high * BASE);
        carry = high;
    }

    if(carry !== 0)
        out.push(carry);

    return out;
}

/**
 * a ÷ 2^count, rounded down.
 *
 * @param {number[]} limbs
 * @param {number} count
 * @returns {number[]}
 */
export function shiftRight(limbs /*:number[]*/, count /*:number*/) /*:number[]*/ {
    const whole = count / BITS | 0
        , bits  = count - whole * BITS
        , out   = [];

    limbs: for(let index = whole; index < limbs.length; ++index) {
        const next = index + 1 < limbs.length ? limbs[index + 1] : 0;

        out.push((limbs[index] >>> bits | next << BITS - bits) & BASE - 1);
    }

    return trim(out);
}

/**
 * The quotient and remainder of a by a divisor below 2^26, not zero.
 *
 * @param {number[]} a
 * @param {number} divisor
 * @returns {object} { quotient, remainder }, both as limbs
 */
function divideSmall(a /*:number[]*/, divisor /*:number*/) /*:object*/ {
    const quotient = new Array(a.length);

    let remainder = 0;

    limbs: for(let index = a.length - 1; index >= 0; --index) {
        const value = remainder * BASE + a[index];

        let digit = Math.floor(value / divisor);

        // The division is of doubles, which may round a quotient up.
        if(digit * divisor > value)
            --digit;

        quotient[index] = digit;
        remainder       = value - digit * divisor;
    } // :limbs

    return { quotient: trim(quotient), remainder: remainder === 0 ? [] : [remainder] };
}

/**
 * a modulo a divisor below 2^26, as a Number: for sieving by small primes.
 *
 * @param {number[]} a
 * @param {number} divisor
 * @returns {number}
 */
export function remainderSmall(a /*:number[]*/, divisor /*:number*/) /*:number*/ {
    let remainder = 0;

    limbs: for(let index = a.length - 1; index >= 0; --index)
        remainder = (remainder * BASE + a[index]) % divisor;

    return remainder;
}

/**
 * The quotient and remainder of a by b, not zero: Knuth's algorithm D.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {object} { quotient, remainder }, both as limbs
 */
export function divide(a /*:number[]*/, b /*:number[]*/) /*:object*/ {
    if(b.length === 0)
        throw new RangeError("Division by zero");

    if(compare(a, b) < 0)
        return { quotient: [], remainder: a.slice() };

    if(b.length === 1)
        return divideSmall(a, b[0]);

    // D1: both shifted so that the divisor's top limb has its top bit set, which
    // keeps each estimate at most two above the true digit.
    const shift = BITS - bitLength([b[b.length - 1]])
        , v     = shiftLeft(b, shift)
        , u     = padded(shiftLeft(a, shift), a.length + 1)
        , n     = v.length
        , top   = v[n - 1]
        , next  = v[n - 2]
        , quotient = new Array(a.length - n + 1);

    digits: for(let j = a.length - n; j >= 0; --j) {
        // D3: the estimate from the top two limbs, corrected by the next one. The
        // division is of doubles, which may round it up by one.
        const high = u[j + n] * BASE + u[j + n - 1];

        let estimate = Math.floor(high / top)
            , rest   = high - estimate * top;

        if(rest < 0) {
            --estimate;
            rest += top;
        }

        correcting: while(estimate >= BASE || estimate * next > rest * BASE + u[j + n - 2]) {
            --estimate;
            rest += top;

            if(rest >= BASE)
                break correcting;
        } // :correcting

        // D4: the estimate times the divisor, taken away.
        let carry    = 0
            , borrow = 0;

        subtracting: for(let index = 0; index < n; ++index) {
            const product = estimate * v[index] + carry;

            carry = product * INVERSE | 0;

            const value = u[index + j] - (product - carry * BASE) - borrow;

            borrow = value < 0 ? 1 : 0;
            u[index + j] = value + borrow * BASE;
        } // :subtracting

        const last = u[j + n] - carry - borrow;

        borrow   = last < 0 ? 1 : 0;
        u[j + n] = last + borrow * BASE;

        // D6: one too many, so the divisor goes back.
        if(borrow !== 0) {
            --estimate;
            carry = 0;

            adding: for(let index = 0; index < n; ++index) {
                const sum = u[index + j] + v[index] + carry;

                carry = sum >= BASE ? 1 : 0;
                u[index + j] = sum - carry * BASE;
            }

            u[j + n] = (u[j + n] + carry) % BASE;
        }

        quotient[j] = estimate;
    } // :digits

    // D8: the remainder is the low limbs, shifted back.
    return { quotient: trim(quotient), remainder: shiftRight(trim(u.slice(0, n)), shift) };
}

/**
 * a modulo m, not zero.
 *
 * @param {number[]} a
 * @param {number[]} m
 * @returns {number[]}
 */
export function mod(a /*:number[]*/, m /*:number[]*/) /*:number[]*/ {
    return compare(a, m) < 0 ? a.slice() : divide(a, m).remainder;
}

/**
 * x·(-1)^xNegative - y·(-1)^yNegative, as a magnitude and a sign.
 *
 * @param {number[]} x
 * @param {boolean} xNegative
 * @param {number[]} y
 * @param {boolean} yNegative
 * @returns {object} { limbs, negative }
 */
function signedSubtract(x /*:number[]*/, xNegative /*:boolean*/, y /*:number[]*/, yNegative /*:boolean*/) /*:object*/ {
    if(xNegative !== yNegative)
        return { limbs: trim(add(x, y)), negative: xNegative };

    return compare(x, y) >= 0 ? { limbs: subtract(x, y), negative: xNegative } : { limbs: subtract(y, x), negative: !xNegative };
}

/**
 * The inverse of a modulo m, above 1: the number below m whose product with a leaves 1,
 * by the extended Euclidean algorithm, or null when a and m share a factor.
 *
 * @param {number[]} a
 * @param {number[]} m
 * @returns {?number[]}
 */
export function modInverse(a /*:number[]*/, m /*:number[]*/) /*:?number[]*/ {
    let previous    = m
        , current   = mod(a, m)
        , before    = { limbs: [], negative: false }
        , after     = { limbs: [1], negative: false };

    // Each remainder is before·a modulo m, with before's sign.
    euclid: while(current.length !== 0) {
        const step = divide(previous, current)
            , next = signedSubtract(before.limbs, before.negative, multiply(step.quotient, after.limbs), after.negative);

        previous = current;
        current  = step.remainder;
        before   = after;
        after    = next;
    } // :euclid

    if(previous.length !== 1 || previous[0] !== 1)
        return null;

    const inverse = mod(before.limbs, m);

    return before.negative && inverse.length !== 0 ? subtract(m, inverse) : inverse;
}

/**
 * The low 26 bits of a × b, for a and b below 2^26: b is split in halves of 13 bits,
 * so each product stays exact.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
function lowProduct(a /*:number*/, b /*:number*/) /*:number*/ {
    return (a * (b & 8191) + a * (b >>> 13) % 8192 * 8192) % BASE;
}

/**
 * What Montgomery's multiplication modulo an odd m, above 1, needs: R is 2^26 for each
 * of m's limbs; `inverse` is -m^-1 modulo 2^26, by Newton's iteration from m's low limb,
 * which is its own inverse modulo 8 and doubles its good bits with each step; `rr` is
 * R^2 modulo m, and `one` is R modulo m, 1 in Montgomery's form.
 *
 * @param {number[]} m
 * @returns {object}
 */
export function montgomery(m /*:number[]*/) /*:object*/ {
    const size = m.length
        , low  = m[0];

    let inverse = low;

    newton: for(let step = 0; step < 4; ++step)
        inverse = lowProduct(inverse, (2 - lowProduct(low, inverse) + BASE) % BASE);

    return {
        modulus:   padded(m, size)
        , size
        , inverse: (BASE - inverse) % BASE
        , rr:      padded(mod(shiftLeft([1], 2 * BITS * size), m), size)
        , one:     padded(mod(shiftLeft([1], BITS * size), m), size)
        , unit:    padded([1], size)
    };
}

/**
 * a × b × R^-1 modulo m, for a and b in the context's form (its size of limbs, below
 * m): CIOS, each row adding a × b's limb and then the multiple of m that clears the
 * low limb, shifted off.
 *
 * @param {object} context - from montgomery
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]} in the same form
 */
export function montMultiply(context /*:object*/, a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    // The constants are read once: compiled, each read of a module's own constant is
    // checked for its temporal dead zone, which cost a fifth of the time here.
    const m       = context.modulus
        , size    = context.size
        , inverse = context.inverse
        , t       = new Array(size + 2)
        , base    = BASE
        , scale   = INVERSE;

    zeroing: for(let index = 0; index < size + 2; ++index)
        t[index] = 0;

    rows: for(let row = 0; row < size; ++row) {
        const factor = a[row];

        let carry = 0
            , sum = 0;

        adding: for(let column = 0; column < size; ++column) {
            sum   = t[column] + factor * b[column] + carry;
            carry = sum * scale | 0;
            t[column] = sum - carry * base;
        }

        sum   = t[size] + carry;
        carry = sum * scale | 0;
        t[size]     = sum - carry * base;
        t[size + 1] = carry;

        // The multiple of m that makes the low limb 0, whose sum is then a limb down.
        const multiple = lowProduct(t[0], inverse);

        sum   = t[0] + multiple * m[0];
        carry = sum * scale | 0;

        reducing: for(let column = 1; column < size; ++column) {
            sum   = t[column] + multiple * m[column] + carry;
            carry = sum * scale | 0;
            t[column - 1] = sum - carry * base;
        }

        sum   = t[size] + carry;
        carry = sum * scale | 0;
        t[size - 1] = sum - carry * base;
        t[size]     = t[size + 1] + carry;
    } // :rows

    // t is below 2m: m is taken away once when t is at least m.
    let over = t[size] !== 0;

    if(!over) {
        over = true;

        comparing: for(let index = size - 1; index >= 0; --index) {
            if(t[index] !== m[index]) {
                over = t[index] > m[index];

                break comparing;
            }
        } // :comparing
    }

    t.length = size;

    if(over) {
        let borrow = 0;

        subtracting: for(let index = 0; index < size; ++index) {
            const difference = t[index] - m[index] - borrow;

            borrow   = difference < 0 ? 1 : 0;
            t[index] = difference + borrow * base;
        }
    }

    return t;
}

/**
 * A number below m in Montgomery's form: a × R modulo m.
 *
 * @param {object} context
 * @param {number[]} limbs
 * @returns {number[]}
 */
export function toMontgomery(context /*:object*/, limbs /*:number[]*/) /*:number[]*/ {
    return montMultiply(context, padded(limbs, context.size), context.rr);
}

/**
 * A number in Montgomery's form as itself, trimmed.
 *
 * @param {object} context
 * @param {number[]} limbs
 * @returns {number[]}
 */
export function fromMontgomery(context /*:object*/, limbs /*:number[]*/) /*:number[]*/ {
    return trim(montMultiply(context, limbs, context.unit));
}

/**
 * a + b modulo m, both in the context's form.
 *
 * @param {object} context
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function modAdd(context /*:object*/, a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    const m    = context.modulus
        , size = context.size
        , out  = new Array(size);

    let carry = 0;

    adding: for(let index = 0; index < size; ++index) {
        const sum = a[index] + b[index] + carry;

        carry      = sum >= BASE ? 1 : 0;
        out[index] = sum - carry * BASE;
    }

    let over = carry !== 0;

    if(!over) {
        over = true;

        comparing: for(let index = size - 1; index >= 0; --index) {
            if(out[index] !== m[index]) {
                over = out[index] > m[index];

                break comparing;
            }
        } // :comparing
    }

    if(over) {
        let borrow = 0;

        subtracting: for(let index = 0; index < size; ++index) {
            const difference = out[index] - m[index] - borrow;

            borrow     = difference < 0 ? 1 : 0;
            out[index] = difference + borrow * BASE;
        }
    }

    return out;
}

/**
 * a - b modulo m, both in the context's form.
 *
 * @param {object} context
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function modSubtract(context /*:object*/, a /*:number[]*/, b /*:number[]*/) /*:number[]*/ {
    const m    = context.modulus
        , size = context.size
        , out  = new Array(size);

    let borrow = 0;

    subtracting: for(let index = 0; index < size; ++index) {
        const difference = a[index] - b[index] - borrow;

        borrow     = difference < 0 ? 1 : 0;
        out[index] = difference + borrow * BASE;
    }

    // Below zero, so m comes back.
    if(borrow !== 0) {
        let carry = 0;

        adding: for(let index = 0; index < size; ++index) {
            const sum = out[index] + m[index] + carry;

            carry      = sum >= BASE ? 1 : 0;
            out[index] = sum - carry * BASE;
        }
    }

    return out;
}

/**
 * base^exponent modulo the context's m, by sliding windows (HAC Algorithm 14.85), with
 * jsbn's window widths for the exponent's length: the odd powers up to 2^width are
 * made first, and each window of the exponent's bits that ends in a 1 takes one of
 * them, after a squaring for each of its bits.
 *
 * @param {object} context  - from montgomery
 * @param {number[]} base   - below m
 * @param {number[]} exponent
 * @returns {number[]} trimmed
 */
export function modPow(context /*:object*/, base /*:number[]*/, exponent /*:number[]*/) /*:number[]*/ {
    const bits = bitLength(exponent);

    if(bits === 0)
        return fromMontgomery(context, context.one);

    const width = bits < 18 ? 1 : bits < 48 ? 3 : bits < 144 ? 4 : bits < 768 ? 5 : 6
        , odd   = [toMontgomery(context, base)]
        , twice = montMultiply(context, odd[0], odd[0]);

    powers: for(let index = 1; index < 1 << width - 1; ++index)
        odd.push(montMultiply(context, odd[index - 1], twice));

    let result = null
        , bit  = bits - 1;

    windows: while(bit >= 0) {
        if(!testBit(exponent, bit)) {
            result = montMultiply(context, result, result);
            --bit;

            continue windows;
        }

        // The window runs from this bit down to the lowest 1 within its width.
        let low = bit - width + 1 < 0 ? 0 : bit - width + 1;

        ending: while(!testBit(exponent, low))
            ++low;

        let value = 0;

        reading: for(let index = bit; index >= low; --index)
            value = value * 2 + (testBit(exponent, index) ? 1 : 0);

        if(result === null) {
            result = odd[value >>> 1]
        } else {
            squaring: for(let index = bit; index >= low; --index)
                result = montMultiply(context, result, result);

            result = montMultiply(context, result, odd[value >>> 1]);
        }

        bit = low - 1;
    } // :windows

    return fromMontgomery(context, result);
}
