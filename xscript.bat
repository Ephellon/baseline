@echo off
rem xscript runs a modern JavaScript file on Windows Script Host, as cscript runs an older one:
rem
rem     xscript hello.js [arguments]   runs it, through run.js
rem     xscript //C app                compiles every .js file in app, into app\dist, through compile.js
rem     xscript //C app\main.js        compiles one file
rem
rem Keep it next to run.js, compile.js and baseline.js. It finds them through its own folder,
rem so a change to baseline.js there takes effect at once, and putting that folder on PATH
rem lets you type xscript anywhere. cscript's own switches, such as //T:30 for a time limit
rem or //X to start the debugger, work here as they do with cscript; //C comes first.
setlocal

if "%~1"=="" goto usage
if /i "%~1"=="//C" goto compile

cscript //nologo "%~dp0run.js" %*
exit /b %errorlevel%

:compile
if "%~2"=="" goto usage
cscript //nologo "%~dp0compile.js" %2 %3 %4 %5 %6 %7 %8 %9
exit /b %errorlevel%

:usage
echo Runs a modern JavaScript file on Windows Script Host.
echo.
echo     xscript FILE [arguments]     runs it
echo     xscript //C FOLDER           compiles every .js file in it, into FOLDER\dist
echo     xscript //C FILE             compiles one file, into its folder's dist
echo.
echo cscript's own switches, such as //T:30 or //X, work too.
exit /b 1
