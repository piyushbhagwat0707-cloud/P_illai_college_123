# Setup Guide — PHCASC Hackocolypse Problem Statement Portal

This application is wired to **Firebase (Firestore + Authentication + Storage)** and includes a lightweight **Express server (`server.ts`)** for passcode-protected admin verification and optional email confirmations.

## 1. Environment Variables
Set these in your environment or AI Studio **Settings → Secrets** panel (never commit secrets):

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `ADMIN_PASSCODE` | Recommended | Server-side passcode for unlocking the Admin Dashboard. If unset during initial preview, the dashboard shows a one-time setup form to claim an admin password. |
| `RESEND_API_KEY` | Optional | Resend API key for sending submission confirmation emails (`POST /api/send-confirmation`). |
| `EMAIL_FROM` | Optional | Verified sender address, e.g. `Hackocolypse <noreply@yourdomain.edu>`. |

## 2. Firebase Configuration & Security Rules
- Project config lives in `firebase-applet-config.json` (provisioned automatically in AI Studio).
- Deploy **Firestore rules** (`firestore.rules`) via Firebase CLI or AI Studio:
  ```bash
  firebase deploy --only firestore:rules
  ```
- Enable **Firebase Storage** in the Firebase Console and apply `storage.rules` so users can attach PDF, DOCX, and image files up to 10 MB:
  ```bash
  firebase deploy --only storage
  ```
- Admin role access in Firestore defaults to the verified email `piyushbhagwat0707@gmail.com`. To add extra admins, create empty marker documents at `/admins/{firebaseAuthUid}` with `{ role: "admin", createdAt: <timestamp> }`.

## 3. Running Locally
```bash
npm install
npm run dev
```
The Express server serves the API routes (`/api/*`) and mounts Vite middleware on port **3000**.

## 4. Reference SQL Schema (Optional Supabase / PostgreSQL Port)
If you later deploy this portal on **Supabase** (PostgreSQL + Auth + Storage), create a public/authenticated bucket named `problem-attachments` and run:

```sql
create table public.problems (
  id text primary key,
  title varchar(120) not null,
  category text not null check (category in ('Healthcare','Education','Agriculture','Fintech','Environment','Smart Cities','Other')),
  description text not null,
  target_users text default '',
  expected_outcome text default '',
  difficulty text not null check (difficulty in ('Easy','Medium','Hard')),
  tags text[] default '{}',
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected','Solved')),
  submitter_name text not null,
  submitter_email text not null,
  organization text default '',
  attachment_name text default '',
  attachment_type text default '',
  attachment_size integer default 0,
  attachment_url text default '',
  upvote_count integer not null default 0,
  comment_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.problem_comments (
  id uuid primary key default gen_random_uuid(),
  problem_id text not null references public.problems(id) on delete cascade,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.problem_upvotes (
  problem_id text not null references public.problems(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (problem_id, user_id)
);
```

Supabase client env vars if porting:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```
