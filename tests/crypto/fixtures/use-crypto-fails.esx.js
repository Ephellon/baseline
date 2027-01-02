// @wsh-only
// Without PowerShell, a file that carries "use crypto" doesn't load: an OperationError,
// before anything of it runs. The run goes on with the GUIDs, and a second file with
// the flag ("use spec" carries it) fails at once, without another try. The command
// that starts PowerShell names a program that isn't there.
baseline.powerShellCommand = 'powershell-not-here.exe -NoProfile -Command -';

/*
 * loading
 * What importing a file gives: "loaded", or the error's name and message.
 */
async function loading(file) {
    try {
        await import(file);

        return 'loaded';
    } catch(error) {
        return error.name + ', a DOMException: ' + (error instanceof DOMException) + ': ' + error.message;
    }
}

/*
 * main
 * Loads both flagged files, then asks for a value.
 */
async function main() {
    console.log(await loading('./flagged/seeded.esx.js'));
    console.log(await loading('./flagged/spec.esx.js'));
    console.log('ran:', globalThis.flaggedRan === true);
    console.log('GUIDs still:', /^[0-9a-f-]{36}$/.test(crypto.randomUUID()));
}

main();
