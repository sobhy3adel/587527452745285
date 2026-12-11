#!/bin/bash
cd "$(dirname "$0")" || exit 1

echo "=================================================="
echo "  PPT Exam Generator Studio - Local Launcher"
echo "=================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js is not installed on this Mac."
  echo "    Please install the LTS version from https://nodejs.org/ and run this again."
  open "https://nodejs.org/"
  read -r -p "Press Enter to close..."
  exit 1
fi

if [ ! -f ".env" ]; then
  if [ -f ".env.example" ]; then
    cp ".env.example" ".env"
    echo "[*] Created .env from .env.example."
  else
    touch ".env"
  fi
  read -r -p "Paste SUPABASE_URL (or press Enter to fill .env later): " USER_SB_URL
  [ -n "$USER_SB_URL" ] && printf '\nSUPABASE_URL="%s"\n' "$USER_SB_URL" >> .env
  read -r -p "Paste SUPABASE_KEY (Secret / service_role key, or Enter to skip): " USER_SB_KEY
  [ -n "$USER_SB_KEY" ] && printf 'SUPABASE_KEY="%s"\n' "$USER_SB_KEY" >> .env
  read -r -p "Choose ADMIN_PASSCODE for /admin (or Enter to set in browser): " USER_ADMIN_PASS
  [ -n "$USER_ADMIN_PASS" ] && printf 'ADMIN_PASSCODE="%s"\n' "$USER_ADMIN_PASS" >> .env
  echo "[OK] Saved .env configuration."
  echo ""
fi

if [ ! -f "node_modules/vite/package.json" ] || [ ! -f "node_modules/tsx/dist/cli.mjs" ] || [ ! -f "node_modules/express/package.json" ]; then
  echo "[*] Installing required packages... Please wait..."
  NODE_ENV= npm install --include=dev --no-audit --no-fund || NODE_ENV= npm install --include=dev --no-audit --no-fund --legacy-peer-deps || {
    echo "[!] Package installation failed. Check your internet connection."
    read -r -p "Press Enter to close..."
    exit 1
  }
  if [ ! -f "node_modules/tsx/dist/cli.mjs" ]; then
    npm install tsx --no-save --no-audit --no-fund --legacy-peer-deps
  fi
  echo ""
fi

echo "[*] Starting local server on http://localhost:3000 ..."
echo "    Admin Dashboard: http://localhost:3000/admin"
echo "    Keep this window open while using the program."
echo ""

(sleep 4 && open "http://localhost:3000") &
if [ -f "node_modules/tsx/dist/cli.mjs" ]; then
  node "node_modules/tsx/dist/cli.mjs" server.ts
elif [ -x "node_modules/.bin/tsx" ]; then
  npm run dev
else
  npx --yes tsx server.ts
fi
