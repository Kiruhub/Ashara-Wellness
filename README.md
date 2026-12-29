# Ashara Wellness

Bilingual (EN / አማ) public booking site and multi-branch staff/management ERP for Ashara Wellness, Addis Ababa.

## Stack

- Next.js 16 (App Router), TypeScript, Tailwind CSS
- PostgreSQL + Prisma 6
- JWT session cookies (`jose`) with role- and branch-scoped RBAC
- Cloudflare R2 (or local `.uploads/` fallback) for bank-transfer screenshots
- Deterministic UTC/JDN Ethiopian calendar utilities (`src/lib/ethiopian.ts`)

## Local setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env` and fill in at least `DATABASE_URL` and `AUTH_SECRET` (>= 24 chars):

   ```bash
   cp .env.example .env
   ```

3. Apply the schema and seed demo data:

   ```bash
   npx prisma migrate deploy   # or: npx prisma db push
   npx prisma generate
   npx tsx prisma/seed.ts
   ```

4. Start the dev server:

   ```bash
   npm run dev
   ```

Open http://localhost:3000. Staff portal is at `/login`.

Demo accounts (`prisma/seed.ts`) all share the password `Ashara2026!`:

| Role | Email |
| --- | --- |
| MANAGER | `manager@ashara.et` |
| ACCOUNTANT | `accountant.spa@ashara.et` |
| RECEPTIONIST | `reception.spa@ashara.et` |
| THERAPIST | `therapist.amina@ashara.et` |

## Deploying to Vercel

The project is connected to `https://github.com/Kiruhub/Ashara-Wellness` and builds from `main`.
**Environment variables must be configured in Vercel → Project → Settings → Environment Variables** for Production (and Preview if desired):

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (e.g. Vercel Postgres / Neon / Supabase pooler URL) |
| `AUTH_SECRET` | Yes | Random string of at least 24 characters |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` | No | Omit to use local storage fallback (not persistent on serverless) |
| `NEXT_PUBLIC_BASE_URL` | No | Public origin URL |

After setting `DATABASE_URL`, run `npx prisma migrate deploy` (or `npx prisma db push`) and `npx tsx prisma/seed.ts` against that database, then trigger a redeploy.

Check `/api/health` for a non-secret readiness probe: `{ ok, database, authSecret, storage }`.
Public pages render a graceful bilingual notice when the database is unavailable instead of crashing.

## Verification

```bash
npx tsc --noEmit
npm run build
npx vitest run
```

## Key workflows

- **Branch-first public booking**: Ashara Wellness Full Spa (`FULL_SPA`) offers the full menu; Ashara Reflexology Studio (`REFLEXOLOGY_ONLY`) offers reflexology plus approved add-ons. Both at Cape Verde St, Addis Ababa.
- **Commissions**: `price_etb * (commission_pct / 100)`, calculated in integer cents; settlement cycles close on the Ethiopian 30th day (Pagume folded into 1 Meskerem).
- **Audit & approvals**: immutable `AuditLog`, `WorkLogEditRequest` diff approval with mandatory reason, manager-verified transfer screenshots, and calendar blocks/days-off that hide public slots.
