// sh.esx.js - the POSIX shell / bash syntax sub-module: its keywords and
// builtins for the highlighting engine. Comments start with #, strings
// are "double" and 'single' quoted, and $NAME variables read as words.

export const sh = {
    keywords: [
        'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do',
        'done', 'case', 'esac', 'function', 'select', 'in', 'time', 'coproc',
        'echo', 'printf', 'cd', 'pwd', 'pushd', 'popd', 'dirs', 'export',
        'readonly', 'local', 'declare', 'typeset', 'set', 'unset', 'shift',
        'exit', 'return', 'break', 'continue', 'source', 'eval', 'exec',
        'test', 'alias', 'unalias', 'bg', 'fg', 'jobs', 'kill', 'wait',
        'trap', 'umask', 'ulimit', 'hash', 'type', 'command', 'builtin',
        'getopts', 'read', 'let', 'true', 'false',
    ]
    , types: []
    , constants: [
        'true', 'false',
    ]
    , lineComments: ['#']
    , blockComments: []
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , operators: '$&|<>()=;'
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
