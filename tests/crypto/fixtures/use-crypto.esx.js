// @wsh-only
// "use crypto": the file draws the secure generator's seed from PowerShell as it
// loads, and the crypto folder takes it at its first request, so every random byte
// after that comes from HMAC_DRBG. Node has no such flag: its bytes are already a
// cryptographic generator's.
"use crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/*
 * main
 * Asks for each kind of random value, after the first has taken the seed.
 */
async function main() {
    const first = crypto.randomUUID();

    console.log('a UUID:', UUID.test(first), first !== crypto.randomUUID());
    console.log('the folder took the seed:', baseline.secureSeed() === null);

    const a = crypto.getRandomValues(new Uint8Array(48))
        , b = crypto.getRandomValues(new Uint8Array(48));

    console.log('48 bytes twice:', a.some((byte, index) => byte !== b[index]), new Set(a).size > 16);

    const words = crypto.getRandomValues(new Uint32Array(3));

    console.log('three words:', words.length, words.every((word) => word >= 0 && word <= 0xFFFFFFFF));

    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

    console.log('an AES key of', (await crypto.subtle.exportKey('raw', key)).byteLength, 'bytes');
}

main();
