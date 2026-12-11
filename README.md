# PPT Exam Generator Studio (Grades 4–10 Science)

## Run Locally on Your PC

1. Install **Node.js (LTS)** from https://nodejs.org/
2. Copy `.env.example` to `.env` and fill in `SUPABASE_URL`, `SUPABASE_KEY` (Secret / `service_role` key), and `ADMIN_PASSCODE`.
3. Install packages & start:
   ```bash
   npm install
   npm run dev
   ```
   Or double-click `Start-Exam-Generator.bat` (Windows) / `Start-Exam-Generator.command` (Mac).
4. Open:
   - Teacher Studio: `http://localhost:3000`
   - Admin Dashboard: `http://localhost:3000/admin`

## Deploy to Cloudflare Pages

1. Push this project to GitHub.
2. In **Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git**:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. In **Settings > Variables and Secrets** add:
   - `SUPABASE_URL`
   - `SUPABASE_KEY` (Secret / `service_role` key — mark as Secret/Encrypt)
   - `ADMIN_PASSCODE` (mark as Secret/Encrypt)
   - `ADMIN_SESSION_SECRET` (random long secret string — mark as Secret/Encrypt)
   - Optional: `SUPABASE_EDGE_FUNCTION_URL`, `EDGE_GATEWAY_SECRET`, `ALLOWED_ORIGINS`
4. Cloudflare Pages automatically runs `/functions/api/[[path]].ts` for all `/api/*` routes.

## Supabase Security Lockdown

Run `supabase_security_rls.sql` in **Supabase SQL Editor** to block public browser access to all tables, and deploy `supabase/functions/exam-gateway/index.ts` as an optional Edge Function gateway.
