// typescript.esx.js - the TypeScript syntax sub-module: JavaScript's
// keywords plus the type-only ones, and the primitive type names.
// Comments and strings match JavaScript's.

export const typescript = {
    keywords: [
        'abstract', 'any', 'as', 'async', 'await', 'break', 'case', 'catch', 'class',
        'const', 'constructor', 'continue', 'declare', 'debugger', 'default', 'delete',
        'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'from',
        'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface',
        'is', 'keyof', 'let', 'namespace', 'never', 'new', 'null', 'of', 'override',
        'readonly', 'return', 'satisfies', 'set', 'static', 'super', 'switch', 'this',
        'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'unknown', 'var', 'void',
        'while', 'with', 'yield',
    ]
    , types: [
        'Array', 'Boolean', 'DataView', 'Date', 'Error', 'Function', 'JSON', 'Map', 'Math',
        'Number', 'Object', 'Promise', 'Proxy', 'Record', 'Reflect', 'RegExp', 'Set',
        'String', 'Symbol', 'WeakMap', 'WeakSet', 'Partial', 'Pick', 'Omit', 'Required',
        'Readonly', 'KeyOf', 'PromiseLike', 'Iterable', 'Iterator', 'ArrayBuffer',
        'Uint8Array', 'Int8Array', 'Uint16Array', 'Uint32Array', 'Float32Array',
        'Float64Array', 'bigint', 'boolean', 'number', 'object', 'string', 'symbol',
    ]
    , constants: [
        'globalThis', 'Infinity', 'NaN', 'undefined',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: ['`']
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
