// python.esx.js - the Python syntax sub-module: its keywords, types and
// constants for the highlighting engine. Strings may carry a prefix
// (r"...", f'...', b"..."), comments start with #, and triple-quoted
// strings may span lines.

export const python = {
    keywords: [
        'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
        'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for',
        'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or',
        'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
    ]
    , types: [
        'bool', 'bytearray', 'bytes', 'complex', 'dict', 'float', 'frozenset', 'int',
        'list', 'object', 'range', 'set', 'str', 'tuple',
    ]
    , constants: [
        'Ellipsis', 'NotImplemented', '__debug__', '__doc__', '__file__', '__name__',
    ]
    , lineComments: ['#']
    , blockComments: []
    , multilineStrings: ['"""', "'''"]
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: true
    , allowStringPrefixes: true
};
