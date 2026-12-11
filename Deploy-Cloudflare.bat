@echo off
title Deploy Directly to Cloudflare Pages
cd /d "%~dp0"

echo ==================================================
echo   Direct Deploy to Cloudflare Pages (No GitHub Needed)
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js is not installed on this PC.
  echo     Download LTS from: https://nodejs.org/
  start https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules\vite\package.json" (
  echo [*] Installing required packages first...
  call npm install --include=dev --no-audit --no-fund
  if errorlevel 1 (
    call npm install --include=dev --no-audit --no-fund --legacy-peer-deps
  )
)

echo [*] Step 1: Building production files into dist\ ...
call npm run build
if errorlevel 1 (
  echo.
  echo [!] Build failed. Fix errors above and try again.
  pause
  exit /b 1
)

echo.
echo [*] Step 2: Uploading dist\ and functions\ to Cloudflare Pages...
echo     (On first run, a Cloudflare browser window will open to sign in.)
echo.
call npx --yes wrangler pages deploy dist

echo.
echo [DONE] Remember to set SUPABASE_URL, SUPABASE_KEY, ADMIN_PASSCODE,
echo        and ADMIN_SESSION_SECRET in Cloudflare Dashboard ^> Variables and Secrets.
echo.
pause
