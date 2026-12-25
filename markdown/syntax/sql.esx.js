// sql.esx.js - the SQL definition: its keywords and types, matched in any case.
// Comments are -- and /* */; strings are '...', with '' as an escaped quote.

export const sql = {
    keywords: [
        'all', 'alter', 'and', 'any', 'as', 'asc', 'between', 'by', 'case',
        'check', 'column', 'constraint', 'create', 'cross', 'current_date',
        'current_time', 'current_timestamp', 'default', 'delete', 'desc',
        'distinct', 'else', 'end', 'except', 'exists', 'foreign', 'from',
        'full', 'group', 'having', 'in', 'index', 'inner', 'insert', 'into',
        'intersect', 'join', 'key', 'left', 'like', 'limit', 'not', 'on', 'or',
        'order', 'outer', 'primary', 'references', 'right', 'select', 'set',
        'table', 'then', 'union', 'unique', 'update', 'values', 'view', 'when',
        'where', 'with',
    ]
    , types: [
        'bigint', 'binary', 'blob', 'boolean', 'char', 'date', 'datetime',
        'decimal', 'double', 'float', 'int', 'integer', 'numeric', 'real',
        'smallint', 'text', 'time', 'timestamp', 'varchar',
    ]
    , constants: [
        'null', 'true', 'false',
    ]
    , lineComments: ['--']
    , blockComments: [['/*', '*/']]
    , multilineStrings: []
    , stringQuotes: ["'"]
    , ignoreCase: true
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
