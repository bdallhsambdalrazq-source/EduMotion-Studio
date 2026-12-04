@echo off
chcp 65001 >nul
title EduMotion Studio 0.7.1 - Windows Launcher
cd /d "%~dp0"

echo ==================================================
echo   EduMotion Studio 0.7.1 - Windows Launcher
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js LTS is required on first build/run.
  echo Please install Node.js 20+ from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Installing npm dependencies...
  call npm install
  if %errorlevel% neq 0 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo [2/3] Building EduMotion Studio desktop bundles...
call npm run build:desktop
if %errorlevel% neq 0 (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)

echo [3/3] Launching EduMotion Studio...
call npm run electron:start
