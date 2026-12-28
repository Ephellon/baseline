# keys.ps1
# The inspector window's keys. Windows Script Host reads its input a line at a
# time, so `xscript //debugger` starts the inspector as
#
#     powershell -NoProfile -File keys.ps1 | cscript inspector.js SESSION
#
# in a window of its own: PowerShell reads each key as it is pressed and writes
# its name as a line (F10, Shift+F11, Ctrl+B, Ctrl+Shift+;, Up, Enter, ...; a
# character as code: and its UTF-16 code in hexadecimal, so no code page can
# change it), `size WIDTHxHEIGHT` when the window's size changes, and `tick` ten
# times a second, which wakes the inspector to read what the program side sent.
# It stops after Ctrl+Q, which closes the inspector: PowerShell's writes to a pipe
# whose reader has gone fail silently, so the pipe closing would not stop it, and
# the window would stay open.

$ErrorActionPreference = 'Stop'
[Console]::TreatControlCAsInput = $true

$out = [Console]::Out

function Send([string] $line) {
    $out.WriteLine($line)
    $out.Flush()
}

# The inspector draws with escape sequences. Windows Terminal takes them, and so
# does a console when the registry's VirtualTerminalLevel is 1; otherwise this
# console is asked to (ENABLE_VIRTUAL_TERMINAL_PROCESSING on its screen), which
# the inspector, writing to the same screen, then has too.
#
# A terminal that hosts the console, as Windows Terminal does for the windows
# Windows hands it (which have no WT_SESSION), keeps keys such as F11 for
# itself; such a console's window is a stand-in of class PseudoConsoleWindow.
# The inspector is told with a line `terminal`, so it names the keys that reach it.
$level = (Get-ItemProperty -Path HKCU:\Console -Name VirtualTerminalLevel -ErrorAction SilentlyContinue).VirtualTerminalLevel
$hosted = [bool]$env:WT_SESSION

if(-not $hosted) {
    try {
        Add-Type -Namespace BaselineDebugger -Name Screen -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool GetConsoleMode(IntPtr handle, out uint mode);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleMode(IntPtr handle, uint mode);
[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr window, System.Text.StringBuilder name, int size);
'@
        $class = New-Object System.Text.StringBuilder 64
        $null = [BaselineDebugger.Screen]::GetClassName([BaselineDebugger.Screen]::GetConsoleWindow(), $class, 64)
        $hosted = $class.ToString() -eq 'PseudoConsoleWindow'

        if($level -ne 1) {
            $screen = [BaselineDebugger.Screen]::CreateFile('CONOUT$', [uint32]3221225472, [uint32]3, [IntPtr]::Zero, [uint32]3, [uint32]0, [IntPtr]::Zero)
            $mode = [uint32]0

            if([BaselineDebugger.Screen]::GetConsoleMode($screen, [ref]$mode)) {
                $null = [BaselineDebugger.Screen]::SetConsoleMode($screen, $mode -bor 4)
            }
        }
    } catch {
        # Left as it is: the inspector's colors and layout will show as text.
    }
}

if($hosted) {
    Send 'terminal'
}

# Key names, as the inspector takes them.
$NAMES = @{
    'UpArrow' = 'Up'; 'DownArrow' = 'Down'; 'LeftArrow' = 'Left'; 'RightArrow' = 'Right'
    'PageUp' = 'PageUp'; 'PageDown' = 'PageDown'; 'Home' = 'Home'; 'End' = 'End'
    'Enter' = 'Enter'; 'Tab' = 'Tab'; 'Escape' = 'Escape'; 'Backspace' = 'Backspace'; 'Delete' = 'Delete'
}

# The punctuation keys, named by what they type on a US keyboard, as DevTools
# names its shortcuts (Ctrl+. for the next call frame, Ctrl+\ to pause).
$MARKS = @{
    'OemPeriod' = '.'; 'OemComma' = ','; 'Oem1' = ';'; 'Oem7' = "'"; 'Oem5' = '\'; 'Oem3' = '`'
    'OemMinus' = '-'; 'OemPlus' = '='; 'Oem2' = '/'; 'Oem4' = '['; 'Oem6' = ']'
}

# A key with Ctrl or Alt is named with its modifiers (Ctrl+B, Ctrl+Shift+;,
# Ctrl+Alt+B); one without them, or a character typed with AltGr (Ctrl and Alt
# together), is the character it types.
function NameOf($key) {
    $control = ($key.Modifiers -band [ConsoleModifiers]::Control) -ne 0
    $alt = ($key.Modifiers -band [ConsoleModifiers]::Alt) -ne 0
    $shift = ($key.Modifiers -band [ConsoleModifiers]::Shift) -ne 0
    $code = $key.Key.ToString()
    $prefix = $(if($control) { 'Ctrl+' } else { '' }) + $(if($alt) { 'Alt+' } else { '' }) + $(if($shift) { 'Shift+' } else { '' })
    $name = $NAMES[$code]
    $typed = [int]$key.KeyChar -ge 32

    if(-not $name -and $code -match '^F([1-9]|1[0-9]|2[0-4])$') {
        $name = $code
    }

    if($name) {
        return $prefix + $name
    }

    if(($control -or $alt) -and -not ($control -and $alt -and $typed)) {
        if($code -match '^[A-Z]$') {
            return $prefix + $code
        }

        if($code -match '^D([0-9])$') {
            return $prefix + $Matches[1]
        }

        if($MARKS[$code]) {
            return $prefix + $MARKS[$code]
        }
    }

    if($typed) {
        return 'code:' + ([int]$key.KeyChar).ToString('X4')
    }

    return 'key:' + $prefix + $code
}

$width = 0
$height = 0
$last = [DateTime]::Now

while($true) {
    if([Console]::WindowWidth -ne $width -or [Console]::WindowHeight -ne $height) {
        $width = [Console]::WindowWidth
        $height = [Console]::WindowHeight
        Send ('size ' + $width + 'x' + $height)
    }

    if([Console]::KeyAvailable) {
        $name = NameOf ([Console]::ReadKey($true))
        Send $name

        if($name -eq 'Ctrl+Q') { break }
    } else {
        Start-Sleep -Milliseconds 25

        if(([DateTime]::Now - $last).TotalMilliseconds -ge 100) {
            $last = [DateTime]::Now
            Send 'tick'
        }
    }
}
