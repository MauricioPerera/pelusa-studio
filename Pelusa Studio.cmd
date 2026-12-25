@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" "studio-launch.cjs"
) else (
  node.exe "studio-launch.cjs"
)
if errorlevel 1 (
  echo No se pudo iniciar Pelusa Studio. Extrae la carpeta completa.
  echo Si usas el proyecto fuente, instala Node.js 22 o superior.
  pause
  exit /b 1
)
endlocal
