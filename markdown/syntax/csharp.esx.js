// csharp.esx.js - the C# syntax sub-module: its keywords, types and
// constants for the highlighting engine. Comments are // and /* */,
// strings are ", ', and verbatim strings (@"..."), which the engine
// carries as multi-line strings. Preprocessor lines (#region, #define)
// are painted as keywords.

export const csharp = {
    keywords: [
        'abstract', 'add', 'alias', 'as', 'ascending', 'async', 'await', 'base',
        'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class',
        'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double',
        'dynamic', 'else', 'enum', 'event', 'explicit', 'extern', 'false',
        'finally', 'fixed', 'float', 'for', 'foreach', 'from', 'get', 'goto',
        'if', 'implicit', 'in', 'init', 'int', 'interface', 'internal', 'is',
        'lock', 'long', 'namespace', 'new', 'null', 'object', 'on', 'operator',
        'out', 'override', 'params', 'partial', 'private', 'protected',
        'public', 'readonly', 'record', 'ref', 'remove', 'return', 'sbyte',
        'sealed', 'select', 'set', 'short', 'sizeof', 'stackalloc', 'static',
        'string', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'typeof',
        'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'value',
        'var', 'virtual', 'void', 'volatile', 'when', 'where', 'while', 'with',
        'yield',
    ]
    , types: [
        'String', 'Object', 'Int32', 'Int64', 'Boolean', 'Double', 'Single',
        'Byte', 'Char', 'Decimal', 'Math', 'Console', 'Array', 'List',
        'Dictionary', 'HashSet', 'Task', 'StringBuilder', 'Exception', 'Guid',
        'DateTime', 'TimeSpan', 'IDisposable', 'IEnumerable', 'IList',
        'IDictionary', 'Action', 'Func',
    ]
    , constants: [
        'null', 'true', 'false',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , preprocessor: true
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
