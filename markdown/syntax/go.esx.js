// go.esx.js - the Go syntax sub-module: its keywords, types and
// constants for the highlighting engine. Comments are // and /* */,
// and raw strings (`...`) may span lines. Capitalized names are left
// alone unless a call follows, so exported functions paint as calls.

export const go = {
    keywords: [
        'break', 'case', 'chan', 'const', 'continue', 'default', 'defer',
        'else', 'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import',
        'interface', 'map', 'package', 'range', 'return', 'select', 'struct',
        'switch', 'type', 'var',
    ]
    , types: [
        'bool', 'byte', 'complex64', 'complex128', 'error', 'float32',
        'float64', 'int', 'int8', 'int16', 'int32', 'int64', 'rune', 'string',
        'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr', 'any',
    ]
    , constants: [
        'true', 'false', 'nil', 'iota',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: ['`']
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
