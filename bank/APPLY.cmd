@echo off
cd /d "%~dp0.."
node "%~dp0install.cjs" && call npm run check && call npm run build && call npm run verify:build && echo Checks passed
pause
