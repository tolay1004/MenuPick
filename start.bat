@echo off
chcp 65001 >nul
title menupickai 서버
cd /d "%~dp0"

echo ============================================
echo   menupickai 서버를 시작합니다
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 설치되어 있지 않습니다.
  echo        https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  echo.
  pause
  exit /b 1
)

echo  사이트 : http://localhost:3000/
echo  관리자 : http://localhost:3000/admin/
echo.
echo  이 창을 닫으면 서버가 종료됩니다.
echo.

node --env-file-if-exists=.env server/index.js
echo.
echo 서버가 종료되었습니다.
pause
