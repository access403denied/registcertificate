@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 goto missing
if not exist "node_modules\hardhat\package.json" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
node server.js --open
if errorlevel 1 goto failed
exit /b 0
:missing
echo Pasang Node.js seri 22 versi 22.13 atau lebih baru, lalu buka kembali file ini.
:failed
pause
exit /b 1
