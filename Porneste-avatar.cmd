@echo off
setlocal
cd /d "%~dp0"

set "AVATAR_NODE=%~dp0.runtime\node.exe"
if not exist "%AVATAR_NODE%" (
    where.exe node.exe >nul 2>&1
    if errorlevel 1 (
        echo Node.js nu a fost gasit. Instaleaza Node.js 22 sau mai recent.
        pause
        exit /b 1
    )
    set "AVATAR_NODE=node.exe"
)

if not exist "node_modules\three\package.json" goto missing_dependencies
if not exist "node_modules\@echogarden\espeak-ng-emscripten\package.json" goto missing_dependencies

"%AVATAR_NODE%" "%~dp0server.mjs"
if errorlevel 1 (
    echo Pornirea a esuat. Verifica mesajul de mai sus.
    pause
    exit /b 1
)
exit /b 0

:missing_dependencies
echo Lipsesc dependentele proiectului. Ruleaza npm install din acest director.
pause
exit /b 1
