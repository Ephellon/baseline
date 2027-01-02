// @wsh-only
// "use powershell" where PowerShell can't start: the work it would hand to .NET rejects
// with an OperationError, rather than being done in ESX after all, and the failure is
// kept, so the next such operation rejects at once. Work .NET wouldn't have done still
// runs in ESX. The command that starts PowerShell names a program that isn't there; it
// is set before the first work, which is when the process starts.
"use powershell";

baseline.powerShellCommand = 'powershell-not-here.exe -NoProfile -Command -';

const subtle = crypto.subtle;

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => (byte < 16 ? '0' : '') + byte.toString(16)).join('');

async function attempt(label, run) {
    try {
        const value = await run();

        console.log(label, '->', value instanceof ArrayBuffer ? hex(value) : value);
    } catch(error) {
        console.log(label, '->', error.name + ', a DOMException: ' + (error instanceof DOMException) + ': ' + error.message);
    }
}

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

/*
 * main
 * Two RSA keys and PBKDF2, which would go to .NET, then the work that stays in ESX.
 */
async function main() {
    const password = await subtle.importKey('raw', new Uint8Array([97, 32, 109, 101, 115, 115, 97, 103, 101]), 'PBKDF2', false, ['deriveBits']);

    await attempt('an RSA key', () => subtle.generateKey(RSA, true, ['sign']));
    await attempt('another', () => subtle.generateKey(RSA, true, ['sign']));
    await attempt('PBKDF2 with a salt of 8', () => subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(8), iterations: 2 }, password, 128));
    await attempt('PBKDF2 with a salt of 4, in ESX', () => subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(4), iterations: 2 }, password, 128));
    await attempt('an AES key, in ESX', async () => (await subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt'])).algorithm.length);
}

main();
