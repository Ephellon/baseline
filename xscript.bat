@echo off
rem xscript runs a modern JavaScript file on Windows Script Host, as cscript runs an older one:
rem
rem     xscript hello.js [arguments]   runs it, through xscript.js
rem     xscript //Cache hello.js       runs it compiled, keeping the copy for later runs
rem     xscript //C app                compiles every .js file in app, into app\dist
rem     xscript //C //R app\main.js    compiles one file, then runs the compiled copy
rem     xscript //highlight hello.js   prints it with its syntax in color (//highlight:lines numbers it)
rem     xscript //debugger hello.js    runs it under the debugger, the inspector in a window of its own
rem     xscript //repl                 reads code an entry at a time, shows its ES3 and runs it
rem     xscript //?                    lists the switches
rem
rem Keep it next to xscript.js and baseline.js. It finds them through its own folder,
rem so a change to baseline.js there takes effect at once, and putting that folder on PATH
rem lets you type xscript anywhere.
rem
rem cscript takes every switch that starts with //, wherever it is on the line, and refuses
rem one it does not know. So this file sorts them. xscript's own (//C, //R, //S, //H, //Job,
rem //O, //Logo, //NoLogo, //highlight, //highlight:lines, //debugger, //repl, //Stats, //Cache, //?) stay here; cscript's (//B, //I, //D, //X, //T:nn, //U) go to cscript;
rem xscript.js learns all of them from XSCRIPT_OPTIONS. //E is refused: it would choose the
rem engine for xscript.js itself. //S saves the switches given with it that choose how a
rem run goes (//Cache, //Logo, //NoLogo, //H and cscript's) in %APPDATA%\xscript\options.txt,
rem and later runs take those first.
rem Quote an argument that holds & | < > or ^.
setlocal
set "HERE=%~dp0"
set "HOST=cscript"
set "LOGO=//NoLogo"
set "SWITCHES="
set "XSCRIPT_OPTIONS="
set "SAVE="
set "SAVING="
set "LOADING="
set "FAILED="
set "ARGS="
set "SAVED=%APPDATA%\xscript\options.txt"

rem Saved switches come first, so the command line can change them.
set "LOADING=1"
if exist "%SAVED%" for /f "usebackq delims=" %%O in ("%SAVED%") do call :options %%O
set "LOADING="

:next
if "%~1"=="" goto done
set "ARG=%~1"
if "%ARG:~0,2%"=="//" goto switch
set ARGS=%ARGS% %1
shift
goto next

:switch
call :option %1
if defined FAILED exit /b 1
shift
goto next

:done
if not defined SAVING goto run
if not exist "%APPDATA%\xscript" mkdir "%APPDATA%\xscript"
> "%SAVED%" echo(%SAVE%
if not defined ARGS (
    echo Command line options are saved.
    exit /b 0
)

:run
%HOST% %LOGO% %SWITCHES% "%HERE%xscript.js" %ARGS%
exit /b %errorlevel%

rem Each saved switch, in turn.
:options
if "%~1"=="" goto :eof
call :option %1
shift
goto options

rem Sorts one switch.
:option
set "OPT=%~1"
if /i "%OPT%"=="//C" goto own
if /i "%OPT%"=="//C:wsc" goto own
if /i "%OPT%"=="//R" goto own
if /i "%OPT%"=="//?" goto own
if /i "%OPT%"=="//highlight" goto own
if /i "%OPT%"=="//highlight:lines" goto own
if /i "%OPT%"=="//debugger" goto own
if /i "%OPT%"=="//repl" goto own
if /i "%OPT%"=="//Stats" goto own
if /i "%OPT%"=="//Cache" goto saveable
if /i "%OPT:~0,6%"=="//Job:" goto own
if /i "%OPT:~0,4%"=="//O:" goto own
if /i "%OPT%"=="//Logo" goto logo
if /i "%OPT%"=="//NoLogo" goto logo
if /i "%OPT%"=="//S" goto save
if /i "%OPT%"=="//B" goto host-switch
if /i "%OPT%"=="//I" goto host-switch
if /i "%OPT%"=="//D" goto host-switch
if /i "%OPT%"=="//X" goto host-switch
if /i "%OPT%"=="//U" goto host-switch
if /i "%OPT:~0,4%"=="//T:" goto host-switch
if /i "%OPT%"=="//H:WScript" goto host
if /i "%OPT%"=="//H:CScript" goto host
if /i "%OPT:~0,4%"=="//E:" goto engine
echo Input Error: Unknown option "%OPT%" specified. 1>&2
set "FAILED=1"
goto :eof

:own
set "XSCRIPT_OPTIONS=%XSCRIPT_OPTIONS% %OPT%"
goto :eof

:logo
set "LOGO=%OPT%"
goto saveable

:host
set "HOST=%OPT:~4%"
goto saveable

:host-switch
set "SWITCHES=%SWITCHES% %OPT%"
goto saveable

:saveable
set "XSCRIPT_OPTIONS=%XSCRIPT_OPTIONS% %OPT%"
if not defined LOADING set "SAVE=%SAVE% %OPT%"
goto :eof

:save
set "SAVING=1"
goto :eof

:engine
echo xscript: %OPT% is refused: it would choose the engine for xscript.js itself, and baseline runs on JScript. 1>&2
set "FAILED=1"
goto :eof
