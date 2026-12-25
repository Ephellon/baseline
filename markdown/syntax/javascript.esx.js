// javascript.esx.js - the JavaScript syntax sub-module: its keywords,
// types and constants for the highlighting engine. Comments are //
// and /* */; strings are ", ', and template literals, which may span
// lines and are carried by the engine as multi-line strings.

export const javascript = {
    keywords: [
        'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
        'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'finally',
        'for', 'function', 'get', 'if', 'import', 'in', 'instanceof', 'let', 'new',
        'of', 'return', 'set', 'static', 'super', 'switch', 'this', 'throw', 'try',
        'typeof', 'var', 'void', 'while', 'with', 'yield', 'from', 'as',
    ]
    , types: [
        'Array', 'ArrayBuffer', 'Boolean', 'DataView', 'Date', 'Error', 'Function',
        'JSON', 'Map', 'Math', 'Number', 'Object', 'Promise', 'Proxy', 'Reflect',
        'RegExp', 'Set', 'String', 'Symbol', 'WeakMap', 'WeakSet',
        'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array',
        'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array',
        'BigUint64Array',
    ]
    , constants: [
        'globalThis', 'Infinity', 'NaN', 'undefined',
    ]
    , lineComments: ['//', '#!']
    , blockComments: [['/*', '*/']]
    , multilineStrings: ['`']
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
