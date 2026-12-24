// @module
// @wsh-only
// The COM describers (inspect-com.esx.js) on Windows Script Host's own objects, and
// the HRESULT decoding of errors. Paths and machine-specific values are masked.
import { inspect } from '../../../console/inspect.esx.js';
import { hresult, sizeText } from '../../../console/inspect-com.esx.js';

const fso   = new ActiveXObject('Scripting.FileSystemObject')
    , shell = new ActiveXObject('WScript.Shell')
    , here  = fso.GetParentFolderName(WScript.ScriptFullName);

/*
 * masked
 * A description with this machine's paths and names replaced by fixed words.
 */
function masked(text) {
    return text
        .split(here.split('\\').join('\\\\')).join('<here>')
        .split(here).join('<here>')
        .split(WScript.ScriptName).join('<script>')
        .replace(/"\\\\[^"]*"/g, '"<network>"')
        .replace(/Version: "[\d.]+"/, 'Version: "<version>"')
        .replace(/CurrentDirectory: "[^"]*"/, 'CurrentDirectory: "<cwd>"')
        .replace(/\d+(\.\d+)? (B|KiB|MiB)\b/g, '<size>')
        .replace(/\[[-A-Z]{8}\]/g, '[<attributes>]');
}

log(masked(inspect(WScript)));
log(masked(inspect(shell)));
log(masked(inspect(new ActiveXObject('WScript.Network'))));
log(inspect(fso));
log(masked(inspect(fso.GetFile(WScript.ScriptFullName))));
log(masked(inspect(fso.GetFolder(here))));
log(masked(inspect({ file: fso.GetFile(WScript.ScriptFullName) })));
log(inspect(fso.GetDrive('C:')).replace(/\{ "C:", .* \}/, '{ "C:", <label> }'));
log(inspect(WScript.StdOut).replace(/Line: \d+, Column: \d+/, 'Line: <n>, Column: <n>'));

const dictionary = new ActiveXObject('Scripting.Dictionary');

dictionary.Add('one', 1);
dictionary.Add('two', [2]);
log(inspect(dictionary));
log(inspect({ in: dictionary }, { depth: 0 }));
log(inspect(fso.Drives).replace(/Count: \d+/, 'Count: <n>'));

try {
    fso.GetFile('C:\\no such folder\\no such file.txt');
} catch(error) {
    log(inspect(error));
    log(inspect([error]));
}

log(hresult(-2146828235), '|', hresult(0x80070002 | 0), '|', hresult(0x10000000), '|', hresult(0xA0000001 | 0));
log(sizeText(0), sizeText(1023), sizeText(1024), sizeText(1536), sizeText(5 * 1024 * 1024));

const date = fso.GetFile(WScript.ScriptFullName).DateLastModified;

log(typeof date, /^\d{4}-\d\d-\d\dT/.test(inspect(date)));
