@echo off
setlocal
pushd "%~dp0app" 2>nul || goto missing
if not exist "runtime\node.exe" goto incomplete
if not exist "studio-launch.cjs" goto incomplete
"runtime\node.exe" "studio-launch.cjs"
if errorlevel 1 goto failed
popd
exit /b 0

:incomplete
popd
:missing
echo Extrae todo el ZIP. Conserva la carpeta app junto a Pelusa Studio.cmd.
pause
exit /b 1

:failed
popd
echo No se pudo iniciar Pelusa Studio. Revisa el mensaje anterior.
pause
exit /b 1
