@echo off
title RentaKo - choose who is the admin
cd /d "%~dp0"
echo.
echo   This account can see all shops and change their plans.
echo.
node tools\make-admin.mjs
pause
