// rust.esx.js - the Rust syntax sub-module: its keywords, primitive
// types and constants for the highlighting engine. Comments are // and
// /* */, nested block comments included (the engine's end search finds
// the first */, so a nested comment's inner end closes it early), and
// strings are " and raw strings, which fall back to quoted strings.

export const rust = {
    keywords: [
        'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn',
        'else', 'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in',
        'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return',
        'self', 'Self', 'static', 'struct', 'trait', 'true', 'try', 'type',
        'unsafe', 'use', 'where', 'while',
    ]
    , types: [
        'bool', 'char', 'str', 'i8', 'i16', 'i32', 'i64', 'i128', 'isize',
        'u8', 'u16', 'u32', 'u64', 'u128', 'usize', 'f32', 'f64',
        'String', 'Vec', 'Option', 'Result', 'Box', 'Some', 'None', 'Ok',
        'Err', 'HashMap', 'HashSet', 'BTreeMap', 'BTreeSet',
    ]
    , constants: [
        'true', 'false', 'None', 'Some', 'Ok', 'Err',
    ]
    , lineComments: ['//']
    , blockComments: [['/*', '*/']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , preprocessor: false
    , capitalizeTypes: true
    , allowStringPrefixes: false
};
