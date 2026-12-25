// java.esx.js - the Java syntax sub-module: its keywords, primitive
// and common standard types, and constants for the highlighting
// engine. Text blocks (""") may span lines, as the engine's
// multi-line strings do.

export const java = {
    keywords: [
        'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char',
        'class', 'const', 'continue', 'default', 'do', 'else', 'enum', 'export',
        'extends', 'final', 'finally', 'for', 'goto', 'if', 'implements', 'import',
        'instanceof', 'int', 'long', 'new', 'package', 'permits', 'record', 'requires',
        'return', 'sealed', 'short', 'static', 'super', 'switch', 'this', 'throw',
        'throws', 'transient', 'try', 'var', 'void', 'volatile', 'while', 'yield',
        'module', 'exports', 'opens', 'to', 'transitive', 'uses', 'with',
        'open', 'provides',
    ]
    , types: [
        'String', 'Object', 'Integer', 'Long', 'Boolean', 'Double', 'Float', 'Byte',
        'Character', 'Short', 'Number', 'Math', 'System', 'StringBuilder', 'StringBuffer',
        'ArrayList', 'HashMap', 'HashSet', 'Map', 'Set', 'List', 'Collection', 'Optional',
        'Arrays', 'Collections', 'Objects', 'Exception', 'RuntimeException',
    ]
    , constants: [
        'null', 'true', 'false',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: ['"""']
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
