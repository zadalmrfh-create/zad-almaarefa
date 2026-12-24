@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
where node >nul 2>nul || (echo Node.js 24 is required. & pause & exit /b 1)
node setup.mjs
if errorlevel 1 echo Setup was not completed.
popd
pause
