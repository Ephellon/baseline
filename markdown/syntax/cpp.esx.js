// cpp.esx.js - the C++ syntax sub-module: its keywords, standard types
// and constants for the highlighting engine. Preprocessor lines
// (#include, #define) are painted as keywords, comments are // and
// /* */, and raw strings (R"(...)") fall back to plain quoted
// strings, so a raw string's contents may be mis-painted.

export const cpp = {
    keywords: [
        'alignas', 'alignof', 'and', 'and_eq', 'asm', 'auto', 'bitand', 'bitor',
        'bool', 'break', 'case', 'catch', 'char', 'char8_t', 'char16_t', 'char32_t',
        'class', 'compl', 'concept', 'const', 'consteval', 'constexpr', 'constinit',
        'continue', 'co_await', 'co_return', 'co_yield', 'decltype', 'default', 'delete',
        'do', 'double', 'dynamic_cast', 'const_cast', 'reinterpret_cast', 'static_cast',
        'else', 'enum', 'explicit', 'export', 'extern', 'false', 'float', 'for', 'friend',
        'goto', 'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept',
        'not', 'not_eq', 'nullptr', 'true', 'operator',
        'or', 'or_eq', 'private', 'protected', 'public', 'register', 'requires',
        'return', 'short', 'signed', 'sizeof', 'static', 'struct', 'template', 'this',
        'thread_local', 'throw', 'try', 'typedef', 'typeid', 'typename', 'using',
        'virtual', 'void', 'volatile', 'while', 'xor', 'xor_eq',
    ]
    , types: [
        'std', 'string', 'vector', 'map', 'unordered_map', 'set', 'unordered_set',
        'pair', 'tuple', 'array', 'span', 'optional', 'variant', 'any', 'expected',
        'unique_ptr', 'shared_ptr', 'weak_ptr', 'auto_ptr', 'deque', 'list', 'forward_list',
        'stack', 'queue', 'priority_queue', 'algorithm', 'iostream', 'fstream', 'sstream',
        'cout', 'cerr', 'clog', 'endl', 'size_t', 'ptrdiff_t', 'int32_t', 'int64_t',
        'uint32_t', 'uint64_t', 'int8_t', 'int16_t', 'uint8_t', 'uint16_t', 'byte',
    ]
    , constants: [
        'NULL', 'nullptr', 'true', 'false', 'EOF',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , preprocessor: true
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
