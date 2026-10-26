@echo off
chcp 65001 >nul
title AI Posture Guard
cd /d "%~dp0"

where node >/dev/null 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Lan dau chay: dang cai thu vien ^(can internet^)...
  call npm ci || goto :error
)

if not exist .next\standalone\server.js (
  echo Dang build ung dung...
  call npm run build || goto :error
)

echo Dang mo AI Posture Guard tai http://localhost:3000 ^(dong cua so nay de tat^)
set OPEN_BROWSER=1
call npm start
exit /b 0

:error
echo Co loi xay ra, xem thong bao phia tren.
pause
exit /b 1
