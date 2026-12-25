// c.esx.js - the C syntax sub-module: its keywords, types and constants
// for the highlighting engine. Preprocessor lines (#include, #define)
// are painted as keywords, and comments are // and /* */.

export const c = {
    keywords: [
        'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do',
        'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if',
        'inline', 'int', 'long', 'register', 'restrict', 'return', 'short',
        'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union',
        'unsigned', 'void', 'volatile', 'while', '_Atomic', '_Bool',
        '_Complex', '_Generic', '_Imaginary', '_Noreturn', '_Static_assert',
        '_Thread_local',
    ]
    , types: [
        'size_t', 'ssize_t', 'ptrdiff_t', 'int8_t', 'int16_t', 'int32_t',
        'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'FILE',
        'bool', 'va_list', 'wchar_t',
    ]
    , constants: [
        'NULL', 'EOF', 'true', 'false',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , preprocessor: true
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
