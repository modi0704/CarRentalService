@echo off
title RentaKo - keep this window open
cd /d "%~dp0"

curl -s http://localhost:3000 2>nul | findstr /c:"RentaKo" >nul
if not errorlevel 1 (
  echo RentaKo is already running.
  start "" http://localhost:3000
  exit /b 0
)

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is missing. Install it from https://nodejs.org, then try again.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a==22&&b>17)?0:1)"
if errorlevel 1 (
  echo This Node.js is too old. Install the LTS version from https://nodejs.org, then try again.
  pause
  exit /b 1
)
if not exist node_modules\next echo Getting RentaKo ready for this computer. This can take a few minutes...
call npm install --no-audit --no-fund >"%TEMP%\rentako-install.log" 2>&1
if not exist node_modules\next (
  type "%TEMP%\rentako-install.log"
  echo.
  echo The download did not work. Check your internet, then try again.
  pause
  exit /b 1
)

docker info >nul 2>&1
if not errorlevel 1 goto database
if not exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  echo Docker Desktop is missing. Install it from https://www.docker.com, then try again.
  pause
  exit /b 1
)
echo Starting Docker. This can take a minute or two...
start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set /a tries=0
:waitdocker
ping -n 4 127.0.0.1 >nul
docker info >nul 2>&1
if not errorlevel 1 goto database
set /a tries+=1
if %tries% lss 60 goto waitdocker
echo.
echo Docker did not start. Open Docker Desktop yourself, then try again.
pause
exit /b 1

:database
echo Starting the database. The first time this takes a few minutes...
call npm run db:start >"%TEMP%\rentako-start.log" 2>&1
if not errorlevel 1 call npm run db:update >>"%TEMP%\rentako-start.log" 2>&1
if not errorlevel 1 node tools\first-start.mjs >>"%TEMP%\rentako-start.log" 2>&1
if errorlevel 1 (
  type "%TEMP%\rentako-start.log"
  echo.
  echo The database did not start. Send Claude a screenshot of this window.
  pause
  exit /b 1
)

echo.
echo   RentaKo:     http://localhost:3000
echo   Test emails: http://127.0.0.1:54324
echo.
echo   Keep this window open while you use RentaKo. Close it to stop.
echo.
rem A pretend payment page, only while there is no PayMongo account. It stops by itself when one is used.
start "" /b node tools\pretend-paymongo.mjs
start "" /b powershell -NoProfile -Command "for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest -UseBasicParsing http://localhost:3000 | Out-Null; Start-Process http://localhost:3000; break } catch { Start-Sleep 1 } }"
call npm run dev
pause
