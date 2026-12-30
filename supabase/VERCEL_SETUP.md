# Deploy FindBack SL with Supabase + Vercel

This project is pre-configured for **Vercel** (`vercel.json` and `api/index.ts`) and **Supabase PostgreSQL** (`supabase/schema.sql` and `supabase/storage.sql`).

## 1. Set up Supabase
1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** and run **`supabase/schema.sql`** to create all 8 tables, indexes, Row Level Security (RLS), and the append-only audit log trigger.
3. Open **SQL Editor** and run **`supabase/storage.sql`** to create the private `nic-uploads` Storage bucket.
4. Go to **Project Settings → Database → Connection string → Session pooler** and copy:
   - `Host`
   - `Port` (usually `5432` or `6543`)
   - `Database name` (usually `postgres`)
   - `User`
   - `Password`

## 2. Push this project to GitHub
Export/sync this repository to a GitHub repository. Make sure `.env`, `data/`, and `private_uploads/` are **not** committed to GitHub.

## 3. Deploy on Vercel
1. Go to [Vercel](https://vercel.com/) → **Add New Project** → import your GitHub repository.
2. Vercel automatically detects `vercel.json`:
   - Build command: `npm run build`
   - Output directory: `dist`
   - `/api/*` routes are served by `api/index.ts`
3. Add these **Environment Variables** in Vercel Project Settings:
   - `SQL_HOST` = your Supabase Session Pooler host
   - `SQL_PORT` = `5432` (or your pooler port)
   - `SQL_SSL` = `true`
   - `SQL_DB_NAME` = `postgres`
   - `SQL_USER` = your Supabase pooler username
   - `SQL_PASSWORD` = your Supabase database password
   - `GEMINI_API_KEY` = your Gemini API key (for NIC OCR & translation)
   - `APP_URL` = your Vercel URL (e.g. `https://your-app.vercel.app`)
   - `REPORT_VALIDITY_DAYS` = `90`
   - Optional (for persistent file storage on serverless): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=nic-uploads`
4. Click **Deploy**.

## Important Notes
- **Serverless filesystem**: Vercel functions have a temporary filesystem, so local files written to `private_uploads/` do not persist across deployments. For permanent NIC image storage on Vercel, upload/serve images through the private `nic-uploads` Supabase Storage bucket.
- **Database security**: RLS is enabled on all tables with zero public anon policies. Keep `SQL_PASSWORD` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel server environment variables only—never put them in `VITE_*` variables.
- **First admin setup**: On your fresh Vercel + Supabase deployment, open `/#admin-portal` to create your administrator account using the one-time setup screen.
