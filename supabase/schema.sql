-- HireTrack Day 17 — applications table
-- Paste this whole file into Supabase Dashboard > SQL Editor > Run.
-- Safe to run again: "if not exists" and the drop-policy lines mean a
-- second run changes nothing and deletes no data.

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
  -- and a real date column would reject an empty string.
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

-- Row Level Security: with RLS on, NOTHING can touch the table until a
-- policy allows it. The policies below are the whole security story.
alter table public.applications enable row level security;

-- DAY 17 POLICIES — LEARNING ONLY, READ THIS:
-- There is no login yet (Day 18 adds Supabase Auth). These policies say
-- "the anon key may read and write every row". Anyone who has your
-- Project URL + anon key can therefore read, change or delete this
-- table. Fine on your own machine while learning. Do NOT deploy this
-- publicly with real job data until Day 18 replaces these policies
-- with per-user ones (auth.uid() = user_id).
drop policy if exists "Day 17 anon read" on public.applications;
drop policy if exists "Day 17 anon insert" on public.applications;
drop policy if exists "Day 17 anon update" on public.applications;
drop policy if exists "Day 17 anon delete" on public.applications;

create policy "Day 17 anon read"
  on public.applications for select
  to anon
  using (true);

create policy "Day 17 anon insert"
  on public.applications for insert
  to anon
  with check (true);

create policy "Day 17 anon update"
  on public.applications for update
  to anon
  using (true)
  with check (true);

create policy "Day 17 anon delete"
  on public.applications for delete
  to anon
  using (true);
