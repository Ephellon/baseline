// inspect-com.esx.js
// Describers for Windows Script Host's COM objects, registered with inspect.esx.js
// when this module is imported. JScript shows a COM object as an empty string, so
// each one is recognized by the members it has (typeof a COM method is "unknown")
// and named, with the one or two facts that tell it apart: "#File { "C:\a.txt"
// 1.2 KiB [--A----R] }". Errors that carry a COM result code (HRESULT) get it decoded.

import { describers, isHost, quote } from './inspect.esx.js';

// FACILITIES names the facility codes of an HRESULT (winerror.h, FACILITY_*).
const FACILITIES = {
    0: 'NULL', 1: 'RPC', 2: 'DISPATCH', 3: 'STORAGE', 4: 'ITF', 7: 'WIN32', 8: 'WINDOWS', 9: 'SECURITY'
    , 10: 'CONTROL', 11: 'CERT', 12: 'INTERNET', 13: 'MEDIASERVER', 14: 'MSMQ', 15: 'SETUPAPI', 16: 'SCARD'
    , 17: 'COMPLUS', 18: 'AAF', 19: 'URT', 20: 'ACS', 21: 'DPLAY', 22: 'UMI', 23: 'SXS', 24: 'WINDOWS_CE'
    , 25: 'HTTP', 26: 'USERMODE_COMMONLOG', 27: 'WER', 31: 'USERMODE_FILTER_MANAGER', 32: 'BACKGROUNDCOPY'
    , 33: 'CONFIGURATION', 34: 'STATE_MANAGEMENT', 35: 'METADIRECTORY', 36: 'WINDOWSUPDATE'
    , 37: 'DIRECTORYSERVICE', 38: 'GRAPHICS', 39: 'SHELL', 40: 'TPM_SERVICES', 41: 'TPM_SOFTWARE', 42: 'UI'
    , 43: 'XAML', 44: 'ACTION_QUEUE', 48: 'WINDOWS_SETUP', 49: 'FVE', 50: 'FWP', 51: 'WINRM', 52: 'NDIS'
    , 53: 'USERMODE_HYPERVISOR', 54: 'CMI', 55: 'USERMODE_VIRTUALIZATION', 56: 'USERMODE_VOLMGR', 57: 'BCD'
    , 58: 'USERMODE_VHD', 60: 'SDIAG', 61: 'WEBSERVICES', 62: 'WPN', 63: 'WINDOWS_STORE', 64: 'INPUT'
    , 66: 'EAP', 80: 'WINDOWS_DEFENDER', 81: 'OPC', 82: 'XPS', 83: 'RAS', 84: 'POWERSHELL', 85: 'EAS'
    , 98: 'P2P_INT', 99: 'P2P', 100: 'DAF', 101: 'BLUETOOTH_ATT', 102: 'AUDIO', 109: 'VISUALCPP'
    , 112: 'SCRIPT', 113: 'PARSE', 120: 'BLB', 121: 'BLB_CLI', 122: 'WSBAPP', 128: 'BLBUI', 129: 'USN'
    , 130: 'USERMODE_VOLSNAP', 131: 'TIERING', 133: 'WSB_ONLINE', 134: 'ONLINE_ID', 153: 'DLS', 160: 'SOS'
    , 176: 'DEBUGGERS', 231: 'USERMODE_SPACES', 256: 'DMSERVER', 257: 'DEPLOYMENT_SERVICES_SERVER'
    , 258: 'DEPLOYMENT_SERVICES_IMAGING', 259: 'DEPLOYMENT_SERVICES_MANAGEMENT', 260: 'DEPLOYMENT_SERVICES_UTIL'
    , 261: 'DEPLOYMENT_SERVICES_BINLSVC', 263: 'DEPLOYMENT_SERVICES_PXE', 264: 'DEPLOYMENT_SERVICES_TFTP'
    , 272: 'DEPLOYMENT_SERVICES_TRANSPORT_MANAGEMENT', 278: 'DEPLOYMENT_SERVICES_DRIVER_PROVISIONING'
    , 289: 'DEPLOYMENT_SERVICES_MULTICAST_SERVER', 290: 'DEPLOYMENT_SERVICES_MULTICAST_CLIENT'
    , 293: 'DEPLOYMENT_SERVICES_CONTENT_PROVIDER', 305: 'LINGUISTIC_SERVICES', 885: 'WEB', 886: 'WEB_SOCKET'
    , 1094: 'AUDIOSTREAMING', 1536: 'ACCELERATOR', 1793: 'MOBILE', 1996: 'WMAAECMA', 2049: 'WEP'
    , 2050: 'SYNCENGINE', 2168: 'DIRECTMUSIC', 2169: 'DIRECT3D10', 2170: 'DXGI', 2171: 'DXGI_DDI'
    , 2172: 'DIRECT3D11', 2184: 'LEAP', 2185: 'AUDCLNT', 2200: 'WINCODEC_DWRITE_DWM', 2201: 'DIRECT2D'
    , 2304: 'DEFRAG', 2305: 'USERMODE_SDBUS', 2306: 'JSCRIPT', 2561: 'PIDGENX'
};

// ATTRIBUTES are the FileSystemObject attribute bits a file or folder shows, in display
// order, with the letter shown when the bit is set: compressed (I), alias, a shortcut
// or link (O), archive, directory, volume label (L), system, hidden, read-only.
const ATTRIBUTES = [[2048, 'I'], [1024, 'O'], [32, 'A'], [16, 'D'], [8, 'L'], [4, 'S'], [2, 'H'], [1, 'R']];

// SIZE_UNITS are the binary multiples a size is shown in.
const SIZE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB"];

/*
 * attempt
 * Runs a read that may throw (most COM properties can) and returns its result, or the
 * fallback when it throws.
 */
function attempt(read /*:function*/, fallback /*:any*/) /*:any*/ {
    try {
        return read();
    } catch(error) {
        return fallback;
    }
}

/*
 * hasMethods
 * Whether a COM object has every one of the named methods.
 */
function hasMethods(value /*:object*/, names /*:Array*/) /*:boolean*/ {
    return names.every((name) => typeof value[name] === 'unknown');
}

/*
 * head
 * The start of every COM description: "#" and the object's name.
 */
function head(name /*:string*/, context /*:object*/) /*:string*/ {
    return context.tint('#', 'host') + context.tint(name, 'name');
}

/*
 * named
 * A COM description: "#Name { fact, fact }", or "#Name" when there are no facts.
 */
function named(name /*:string*/, facts /*:Array*/, context /*:object*/) /*:string*/ {
    return facts.length === 0
        ? head(name, context)
        : head(name, context) + ' ' + context.list('{', facts, '}');
}

/*
 * field
 * One "Key: value" fact, the value read from the object and inspected, or left out
 * (null) when reading it throws.
 */
function field(value /*:object*/, key /*:string*/, context /*:object*/) /*:?string*/ {
    const MISSING = {}
        , read    = attempt(() => value[key], MISSING);

    return read === MISSING
        ? null
        : context.tint(key, 'key') + ': ' + context.inspect(read);
}

/*
 * facts
 * The "Key: value" facts of the named properties, skipping those that cannot be read.
 */
function facts(value /*:object*/, keys /*:Array*/, context /*:object*/) /*:Array*/ {
    return keys.map((key) => field(value, key, context)).filter((fact) => fact !== null);
}

/*
 * path
 * A path or name, quoted in full: cutting the middle out of a path, as a nested string
 * is cut, would hide which file it is.
 */
function path(text /*:string*/, context /*:object*/) /*:string*/ {
    return context.tint(quote(String(text)), 'string');
}

/*
 * attributeText
 * A file or folder's attributes as letters, "-" for each bit that is not set: "--A----R".
 */
function attributeText(bits /*:number*/) /*:string*/ {
    return ATTRIBUTES.map((pair) => (bits & pair[0]) !== 0 ? pair[1] : '-').join('');
}

/*
 * sizeText
 * A size in bytes in the largest binary unit that keeps it at 1 or more: "512 B", "1.2 KiB".
 */
export function sizeText(bytes /*:number*/) /*:string*/ {
    let value  = bytes
        , unit = 0;

    while(value >= 1024 && unit < SIZE_UNITS.length - 1) {
        value /= 1024;
        ++unit;
    }

    return unit === 0
        ? bytes + ' ' + SIZE_UNITS[0]
        : Math.round(value * 10) / 10 + ' ' + SIZE_UNITS[unit];
}

/*
 * itemsOf
 * The items of a COM array (a VBArray, which Keys() and Items() return) as a JavaScript array.
 */
function itemsOf(safeArray /*:any*/) /*:Array*/ {
    return new VBArray(safeArray).toArray();
}

/*
 * hostDescriber
 * Registers a describer for host objects that pass a test.
 */
function hostDescriber(test /*:function*/, describe /*:function*/) /*:void*/ {
    describers.push({
        test:       (value) => isHost(value) && test(value)
        , describe
    });
}

// WScript, the host object itself
hostDescriber((value) => hasMethods(value, ['Echo', 'CreateObject', 'Quit']), (value, context) => {
    return named('WScript', facts(value, ['Version', 'ScriptName'], context), context);
});

// WScript.Shell
hostDescriber((value) => hasMethods(value, ['AppActivate', 'SendKeys']), (value, context) => {
    return named('WshShell', facts(value, ['CurrentDirectory'], context), context);
});

// WScript.Network: "\\COMPUTER\user"
hostDescriber((value) => hasMethods(value, ['EnumNetworkDrives']), (value, context) => {
    const who = attempt(() => '\\\\' + value.ComputerName + '\\' + value.UserName, null);

    return named('WshNetwork', who === null ? [] : [path(who, context)], context);
});

// WshScriptExec, from WshShell.Exec
hostDescriber((value) => hasMethods(value, ['Terminate']) && typeof value.ProcessID === 'number', (value, context) => {
    return named('WshScriptExec', facts(value, ['ProcessID', 'Status', 'ExitCode'], context), context);
});

// Scripting.FileSystemObject
hostDescriber((value) => hasMethods(value, ['BuildPath', 'GetFile']), (value, context) => {
    return named('FileSystemObject', [], context);
});

// Scripting.Drive: "C:" and its volume name, or "not ready"
hostDescriber((value) => typeof value.DriveLetter === 'string' && typeof value.IsReady === 'boolean', (value, context) => {
    const ready = value.IsReady
        , label = ready ? attempt(() => value.VolumeName, '') : '';

    return named('Drive', [
        path(value.Path, context)
        , ready ? path(label, context) : context.tint("not ready", 'special')
    ], context);
});

// Scripting.Folder: its path and attributes
hostDescriber((value) => typeof value.IsRootFolder === 'boolean' && hasMethods(value, ['CreateTextFile']), (value, context) => {
    return named('Folder', [
        path(value.Path, context)
        , '[' + attributeText(value.Attributes | 0) + ']'
    ], context);
});

// Scripting.File: its path, size and attributes
hostDescriber((value) => hasMethods(value, ['OpenAsTextStream']), (value, context) => {
    return named('File', [
        path(value.Path, context)
        , context.tint(sizeText(Number(value.Size)), 'number')
        , '[' + attributeText(value.Attributes | 0) + ']'
    ], context);
});

// Scripting.TextStream: where it is
hostDescriber((value) => hasMethods(value, ['ReadLine', 'WriteLine']), (value, context) => {
    return named('TextStream', facts(value, ['Line', 'Column'], context), context);
});

// ADODB.Stream
hostDescriber((value) => hasMethods(value, ['LoadFromFile', 'SaveToFile']), (value, context) => {
    return named('Stream', facts(value, ['Type', 'Size', 'Position'], context), context);
});

// Scripting.Dictionary: its entries, as a Map shows them
hostDescriber((value) => hasMethods(value, ['Exists', 'Keys', 'Items']), (value, context) => {
    const keys  = itemsOf(value.Keys())
        , items = [];

    if(context.tooDeep())
        return head('Dictionary', context) + '(' + context.tint(String(keys.length), 'name') + ')';

    entries: for(const key of keys) {
        if(items.length === context.settings.maxItems) {
            items.push(context.tint("\u2026 " + (keys.length - items.length) + " more", 'special'));

            break entries;
        }

        items.push(context.inspect(key) + ' => ' + context.inspect(value.Item(key)));
    } // :entries

    return head('Dictionary', context) + '(' + context.tint(String(keys.length), 'name') + ') ' + context.list('{', items, '}');
});

// WScript.Arguments: its arguments, as an array shows them
hostDescriber((value) => typeof value.Named === 'object' && typeof value.Unnamed === 'object' && typeof value.length === 'number', (value, context) => {
    const items = [];

    if(context.tooDeep())
        return head('WshArguments', context) + '(' + context.tint(String(value.length), 'name') + ')';

    elements: for(let index = 0; index < value.length; ++index) {
        if(index === context.settings.maxItems) {
            items.push(context.tint("\u2026 " + (value.length - index) + " more", 'special'));

            break elements;
        }

        items.push(context.inspect(value.Item(index)));
    } // :elements

    return head('WshArguments', context) + '(' + context.tint(String(value.length), 'name') + ') ' + context.list('[', items, ']');
});

// SWbemDateTime
hostDescriber((value) => hasMethods(value, ['GetVarDate', 'SetVarDate']), (value, context) => {
    return named('WMI-DateTime', [context.inspect(attempt(() => new Date(value.GetVarDate(false)), null))], context);
});

// SWbemObject: its class and the property that names it
hostDescriber((value) => hasMethods(value, ['GetObjectText_']), (value, context) => {
    const name = attempt(() => value.Path_.Class, '') || 'Object';

    return named('WMI ' + name, facts(value, ['Name', 'Caption'], context).slice(0, 1), context);
});

// SWbemObjectSet
hostDescriber((value) => hasMethods(value, ['ItemIndex']), (value, context) => {
    return named('WMI ObjectSet', facts(value, ['Count'], context), context);
});

// SWbemServices
hostDescriber((value) => hasMethods(value, ['ExecQuery', 'InstancesOf']), (value, context) => {
    return named('WMI Services', [], context);
});

// SWbemLocator
hostDescriber((value) => hasMethods(value, ['ConnectServer']), (value, context) => {
    return named('WMI Locator', [], context);
});

// WIA.ImageFile: width × height × bits per pixel
hostDescriber((value) => hasMethods(value, ['SaveFile']) && typeof value.PixelDepth === 'number', (value, context) => {
    return named('ImageFile', [context.tint(value.Width + " \u00D7 " + value.Height + " \u00D7 " + value.PixelDepth + "bpp", 'number')], context);
});

// Any other collection: its count
hostDescriber((value) => typeof value.Count === 'number' || hasMethods(value, ['Item']), (value, context) => {
    return named('Collection', facts(value, ['Count'], context), context);
});

/*
 * hresult
 * Decodes a COM result code into the text an error shows after its message:
 * "HRESULT 0x800A0035: CONTROL #53, failure". The flags shown are the severity bit
 * (31, "failure"), the customer bit (29, "customer") and the NTSTATUS bit (28,
 * "NTSTATUS").
 */
export function hresult(code /*:number*/) /*:string*/ {
    const unsigned = code >>> 0
        , facility = (unsigned >>> 16) & 0x7FF
        , number   = unsigned & 0xFFFF
        , flags    = [];

    if((unsigned & 0x80000000) !== 0)
        flags.push("failure");

    if((unsigned & 0x20000000) !== 0)
        flags.push("customer");

    if((unsigned & 0x10000000) !== 0)
        flags.push("NTSTATUS");

    return "HRESULT 0x" + unsigned.toString(16).toUpperCase().padStart(8, '0') + ': '
        + (FACILITIES[facility] ?? "FACILITY " + facility) + ' #' + number
        + (flags.length > 0 ? ', ' + flags.join(', ') : '');
}

// Errors that carry a COM result code, as JScript's runtime errors and COM failures do
describers.push({
    test:       (value) => value instanceof Error && typeof value.number === 'number' && value.number < 0
    , describe: (value, context) => {
        const text = context.generic(value)
            , note = context.tint('(' + hresult(value.number) + ')', 'special');

        if(context.depth > 0)
            return text.replace(/\]((?:\x1B\[[0-9;]*m)*)$/, function($0, $1, $$, $_) {
                return ' ' + note + ']' + $1;
            });

        const lineEnd = text.indexOf('\n');

        return lineEnd < 0
            ? text + ' ' + note
            : text.slice(0, lineEnd) + ' ' + note + text.slice(lineEnd);
    }
});

// Any other host object
hostDescriber(() => true, (value, context) => {
    return named('Object', [], context);
});
