#!/bin/bash
cd "$(dirname "$0")" || exit 1

echo "=================================================="
echo "  Direct Deploy to Cloudflare Pages (No GitHub Needed)"
echo "=================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js is not installed. Download LTS from https://nodejs.org/"
  open "https://nodejs.org/"
  read -r -p "Press Enter to close..."
  exit 1
fi

if [ ! -f "node_modules/vite/package.json" ]; then
  echo "[*] Installing required packages first..."
  npm install --include=dev --no-audit --no-fund || npm install --include=dev --no-audit --no-fund --legacy-peer-deps
fi

echo "[*] Step 1: Building production files into dist/ ..."
npm run build || {
  echo "[!] Build failed."
  read -r -p "Press Enter to close..."
  exit 1
}

echo ""
echo "[*] Step 2: Uploading dist/ and functions/ to Cloudflare Pages..."
echo "    (On first run, a Cloudflare browser window will open to sign in.)"
echo ""
npx --yes wrangler pages deploy dist

echo ""
echo "[DONE] Remember to set SUPABASE_URL, SUPABASE_KEY, ADMIN_PASSCODE,"
echo "       and ADMIN_SESSION_SECRET in Cloudflare Dashboard > Variables and Secrets."
read -r -p "Press Enter to close..."
