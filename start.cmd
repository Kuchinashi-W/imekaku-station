@echo off
cd /d "%~dp0"
for %%E in ("node_modules\electron\dist\electron.exe" "..\cocktail-to-excel\node_modules\electron\dist\electron.exe" "..\displayimage\node_modules\electron\dist\electron.exe") do if exist "%%~E" (
  start "" "%%~fE" "%CD%"
  exit /b
)
echo Run npm install in this folder first.
pause
