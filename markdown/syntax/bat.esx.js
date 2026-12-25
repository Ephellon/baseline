// bat.esx.js - the Windows batch (bat, cmd) definition: its commands and words,
// matched in any case. A line that starts with REM or :: is a comment (an @ may
// come first). Variables are %NAME%, quoted stretches ("...") are strings, and
// everything else is words and operators.

export const bat = {
    keywords: [
        'call', 'cd', 'chdir', 'choice', 'cls', 'copy', 'del', 'dir', 'echo',
        'endlocal', 'erase', 'exit', 'for', 'goto', 'if', 'md', 'mkdir',
        'move', 'pause', 'popd', 'pushd', 'rd', 'ren', 'rename', 'rmdir',
        'set', 'setlocal', 'shift', 'start', 'timeout', 'type',
        'exist', 'not', 'defined', 'do', 'in', 'else',
    ]
    , types: []
    , constants: [
        'date', 'time', 'random', 'cmdextversion', 'errorlevel',
    ]
    , lineComments: []
    , lineStartComments: ['rem', '::']
    , blockComments: []
    , multilineStrings: []
    , stringQuotes: ['"']
    , operators: '%&|<>()=!~^@'
    , ignoreCase: true
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
