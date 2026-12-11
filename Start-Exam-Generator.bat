@echo off
title PPT Exam Generator Studio
cd /d "%~dp0"

echo ==================================================
echo   PPT Exam Generator Studio - Local Launcher
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js is not installed on this PC.
  echo     Please download and install the LTS version from: https://nodejs.org/
  echo     Then double-click this file again.
  echo.
  start https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy /y ".env.example" ".env" >nul
    echo [*] Created .env from .env.example.
  ) else (
    type nul > ".env"
  )
  echo.
  set /p "USER_SB_URL=Paste SUPABASE_URL (or press Enter to fill .env later): "
  if defined USER_SB_URL (
    >>".env" echo SUPABASE_URL="%USER_SB_URL%"
  )
  set /p "USER_SB_KEY=Paste SUPABASE_KEY (Secret / service_role key, or Enter to skip): "
  if defined USER_SB_KEY (
    >>".env" echo SUPABASE_KEY="%USER_SB_KEY%"
  )
  set /p "USER_ADMIN_PASS=Choose ADMIN_PASSCODE for /admin (or Enter to set in browser): "
  if defined USER_ADMIN_PASS (
    >>".env" echo ADMIN_PASSCODE="%USER_ADMIN_PASS%"
  )
  echo [OK] Saved .env configuration.
  echo.
)

set "NEED_INSTALL=0"
if not exist "node_modules\vite\package.json" set "NEED_INSTALL=1"
if not exist "node_modules\tsx\dist\cli.mjs" set "NEED_INSTALL=1"
if not exist "node_modules\.bin\tsx.cmd" set "NEED_INSTALL=1"
if not exist "node_modules\express\package.json" set "NEED_INSTALL=1"

if "%NEED_INSTALL%"=="1" (
  echo [*] Installing required packages... Please wait...
  set "NODE_ENV="
  call npm install --include=dev --no-audit --no-fund
  if errorlevel 1 (
    echo [*] Retrying package installation with compatible peer mode...
    call npm install --include=dev --no-audit --no-fund --legacy-peer-deps
  )
  if not exist "node_modules\tsx\dist\cli.mjs" (
    echo [*] Installing tsx runner directly...
    call npm install tsx --no-save --no-audit --no-fund --legacy-peer-deps
  )
  if not exist "node_modules\vite\package.json" (
    echo.
    echo [!] Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
  echo.
)

echo [*] Starting local server on http://localhost:3000 ...
echo     Admin Dashboard: http://localhost:3000/admin
echo     Keep this window open while using the program.
echo.

start "" /b cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:3000"
if exist "node_modules\tsx\dist\cli.mjs" (
  node "node_modules\tsx\dist\cli.mjs" server.ts
) else if exist "node_modules\.bin\tsx.cmd" (
  call npm run dev
) else (
  call npx --yes tsx server.ts
)

if errorlevel 1 (
  echo.
  echo [!] Server stopped with an error.
  pause
)
