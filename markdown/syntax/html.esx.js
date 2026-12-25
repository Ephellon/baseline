// html.esx.js - the HTML syntax sub-module: markup mode, with comments
// <!-- ... -->, tags painted as types, attribute names as keywords and
// quoted values as strings. Text between tags is plain. Script and
// style contents are not treated specially.

export const html = {
    keywords: []
    , types: []
    , constants: []
    , lineComments: []
    , blockComments: [['<!--', '-->']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , operators: '<>/='
    , markup: true
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
