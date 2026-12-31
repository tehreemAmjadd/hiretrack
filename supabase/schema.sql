-- HireTrack Day 18 — per-user applications table (Supabase Auth)
-- Paste this whole file into Supabase Dashboard > SQL Editor > Run.
-- Safe to run again: "if not exists" and the drop-policy lines mean a
-- second run changes nothing and deletes no data.
--
-- ORDER MATTERS (see AUTH_GUIDE.md): enable the GitHub provider and
-- sign in to HireTrack once BEFORE running this file. That first
-- login creates your row in auth.users, and the claim step below
-- hands your Day 17 rows (which have no owner yet) to that account.
-- If you skipped Day 17's SQL entirely, this file also creates the
-- table from scratch — nothing else to run.

create table if not exists public.applications (
  -- The app already generates ids (crypto.randomUUID), so the id is
  -- text from the app, not a database-generated number. That is what
  -- lets localStorage rows and cloud rows be the same rows.
  id text primary key,
  company text not null,
  role text not null,
  location text not null default '',
  job_type text not null default 'Remote',
  salary text not null default '',
  status text not null default 'Wishlist',
  -- Dates stay text on purpose: the app uses '' for "no date yet",
  -- and a real date column would reject empty strings.
  date_applied text not null default '',
  follow_up_date text not null default '',
  job_link text not null default '',
  notes text not null default '',
  -- Date.now() from the app (milliseconds), so ordering matches local.
  created_at_ms bigint not null default 0,
  -- Interview prep checklist {research, questions, thankYou} as JSON.
  prep jsonb not null default '{}'::jsonb,
  is_sample boolean not null default false,
  -- Server-side bookkeeping only; the app does not read this.
  updated_at timestamptz not null default now()
);

-- Day 18: every row gets an owner. default auth.uid() means the
-- database itself stamps new rows with the signed-in user's id even
-- if the app forgot; the app also sends user_id explicitly.
alter table public.applications
  add column if not exists user_id uuid
  references auth.users (id) on delete cascade
  default auth.uid();

-- Claim Day 17 rows: rows created before login existed have
-- user_id = null. If exactly one auth user exists (you, after your
-- first GitHub login), those rows are yours — assign them. If zero
-- or several users exist this does nothing, on purpose: guessing an
-- owner would hand data to the wrong account.
update public.applications
set user_id = (select id from auth.users order by created_at limit 1)
where user_id is null
  and (select count(*) from auth.users) = 1;

-- Row Level Security: with RLS on, NOTHING can touch the table until a
-- policy allows it. The policies below are the whole security story.
alter table public.applications enable row level security;

-- Remove the Day 17 learning policies (anon key could read/write
-- every row). From now on only a signed-in user, and only their
-- own rows: auth.uid() is the id inside the login token.
drop policy if exists "Day 17 anon read" on public.applications;
drop policy if exists "Day 17 anon insert" on public.applications;
drop policy if exists "Day 17 anon update" on public.applications;
drop policy if exists "Day 17 anon delete" on public.applications;
drop policy if exists "Day 18 own read" on public.applications;
drop policy if exists "Day 18 own insert" on public.applications;
drop policy if exists "Day 18 own update" on public.applications;
drop policy if exists "Day 18 own delete" on public.applications;

create policy "Day 18 own read"
  on public.applications for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Day 18 own insert"
  on public.applications for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Day 18 own update"
  on public.applications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Day 18 own delete"
  on public.applications for delete
  to authenticated
  using (auth.uid() = user_id);
