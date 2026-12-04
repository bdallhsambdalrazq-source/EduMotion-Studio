@echo off
chcp 65001 >nul
title EduMotion Studio 0.7.1 - Verified Windows Build
cd /d "%~dp0"

echo ==========================================================
echo   EduMotion Studio 0.7.1 - Verify and Build Windows Setup
echo ==========================================================
echo.

where powershell.exe >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Windows PowerShell is required.
  pause
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\verify-and-build-windows.ps1"
if %errorlevel% neq 0 (
  echo.
  echo [ERROR] Verification or Windows installer build failed.
  echo Send the newest log from build-logs to the developer.
  pause
  exit /b 1
)

echo.
echo [SUCCESS] Verification and installer build completed.
echo Installer: release\EduMotion Studio Setup.exe
echo Manifest: release\BUILD-MANIFEST.txt
pause
