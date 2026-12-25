// ps1.esx.js - the PowerShell definition: its keywords, common cmdlets, types and
// automatic variables, matched in any case, as PowerShell matches them. Comments
// are # and <# #>, strings are "double" and 'single' quoted, and a word may be a
// $variable or a Verb-Noun cmdlet (a cmdlet before '(' paints as a function).

export const ps1 = {
    keywords: [
        'begin', 'break', 'catch', 'class', 'continue', 'data', 'do', 'dynamicparam',
        'else', 'elseif', 'end', 'enum', 'exit', 'filter', 'finally', 'for', 'foreach',
        'function', 'if', 'in', 'inline', 'param', 'process', 'return', 'switch', 'throw',
        'trap', 'try', 'until', 'using', 'var', 'while',
        'Get-ChildItem', 'Set-Location', 'Get-Content', 'Set-Content', 'Write-Host',
        'Write-Output', 'Write-Error', 'Write-Warning', 'New-Item', 'Remove-Item',
        'Test-Path', 'Get-Command', 'Invoke-Expression', 'Start-Process',
    ]
    , types: [
        'string', 'int', 'long', 'bool', 'double', 'decimal', 'char', 'byte',
        'datetime', 'array', 'hashtable',
    ]
    , constants: [
        '$true', '$false', '$null', '$_', '$PSItem', '$args', '$input', '$this',
        '$Host', '$HOME', '$PWD', '$PROFILE', '$PID', '$Error',
    ]
    , lineComments: ['#']
    , blockComments: [['<#', '#>']]
    , multilineStrings: []
    , stringQuotes: ['"', "'"]
    , operators: '$&|<>()=;'
    , wordPattern: /^[$A-Za-z_][\w]*(?:-[A-Za-z]\w*)*/
    , ignoreCase: true
    , preprocessor: false
    , capitalizeTypes: false
    , allowStringPrefixes: false
};
