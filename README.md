# HireTrack — Job Application Tracker

Track every job application in one place: pipeline status, interviews, offers and
follow-ups. Built as a daily-commit project — one small, shippable feature per day.

**Live demo:** deploy free on Vercel (see below).

## Features

- **Dashboard stats** — total applications, interviews, offers, rejections and
  response rate, computed live from your data.
- **Full CRUD** — add, edit and delete applications. Fields: company, role,
  location, job type (Remote / Hybrid / On-site), salary, status, date applied,
  job link and notes.
- **Status pipeline** — Wishlist → Applied → Screening → Interview → Offer →
  Rejected, with colored badges and one-click status filters, plus text search
  and job-type filter.
- **Status charts** — a donut + bar chart of applications per status, computed
  live from your data (pure CSS/SVG, no chart library). All six pipeline
  stages are always shown, even at zero.
- **CSV export** — an "Export CSV" button downloads the visible applications
  (all of them when no filter or search is active) as a spreadsheet-ready
  `.csv` file, with proper quoting and a UTF-8 BOM for Excel.
- **Sort options** — sort the list by date applied (newest or oldest first),
  company A–Z, or next follow-up date; the CSV export follows the chosen
  order.
- **Salary insights** — average, lowest and highest salary across your
  applications, computed live from the salary field (ranges use their
  midpoint for the average), with a range bar marking the average and a
  count of how many applications list a salary.
- **Deadline reminders** — a "Due this week" section listing follow-ups
  due in the next 7 days, soonest first, with "Today" / "Tomorrow"
  highlighted. Closed applications (Offer / Rejected) are left out;
  overdue follow-ups already surface in the alert banner.
- **Duplicate check** — adding (or editing to) a company + role that already
  exists shows an inline warning naming the existing entry — its status and
  date applied — with an "Add anyway" option. A warn-and-confirm, never a
  hard block: legitimate re-applications always go through.
- **Dark mode** — a light/dark theme toggle in the header, persisted in
  localStorage and following your system preference on first visit.
- **Search history** — your last 5 searches (saved on Enter or when you
  leave the search box) appear as one-click chips under the search bar,
  newest first, with a Clear button. Stored in localStorage like
  everything else.
- **Quick follow-up actions** — every open application with a follow-up
  date gets two one-tap buttons: "Followed up — next in 7 days" moves the
  next nudge a week out, and "Snooze 3 days" pushes the date forward
  (from today when it is already overdue). No edit form needed.
- **Backup & restore** — "Backup" downloads every application as a JSON
  file; "Restore" merges a backup back in, skipping company + role pairs
  already tracked, so importing twice changes nothing. This is the safety
  net for data that otherwise lives only in localStorage.
- **Interview prep notes** — an expandable per-application checklist
  (company research, questions to ask, thank-you note sent) with a "x of 3
  done" progress count, saved with the application in localStorage.
- **Pipeline conversion** — how far real applications get (Applied →
  Screening → Interview → Offer) with counts and percentages; sample rows
  and Wishlist never count.
- **Follow-up tracking** — a next follow-up date per application; overdue
  follow-ups are highlighted and counted in an alert banner.
- **Sample data** — three clearly fictional applications ship with the app so
  the UI is demonstrable on first run. Delete any (or all) of them.
- **Optional Supabase sync** — set two env vars and applications sync to
  your own Supabase (Postgres) project, with localStorage kept as the
  offline cache and a sync status indicator in the header. Without the
  env vars the app is localStorage-only, exactly as before. See
  `SUPABASE_GUIDE.md` — including why this stays local until auth (Day 18).
- **Private by design** — by default everything is stored in your browser
  (localStorage). No account, no backend, no database, no API keys.

## Tech stack

- Next.js 16 (App Router) + TypeScript + React 19
- Plain CSS (no Tailwind, no CSS framework)
- Sora (display) + Plus Jakarta Sans (body) via `next/font/google`
- Inline SVG icons only — zero emojis in the UI

## Setup

```bash
npm install
npm run dev
# open http://localhost:3000
```

Optional cloud sync: copy `.env.example` to `.env.local`, add your
Supabase Project URL + anon key, and run `supabase/schema.sql` in the
Supabase SQL Editor. Full walkthrough in `SUPABASE_GUIDE.md`. Skip it and
the app runs on localStorage only.

Production build:

```bash
npm run build
npm run start
```

## Deploy on Vercel

1. Push this repo to GitHub.
2. On [vercel.com](https://vercel.com/new), import the repo (framework: Next.js).
3. Deploy — no environment variables needed. (Do not add the Supabase
   env vars to a public deploy until Day 18 auth; see `SUPABASE_GUIDE.md`.)

## 14-day roadmap (one feature per day, one commit each)

Ship one row per day. Each row is a single focused commit — keep the app green
and working after every one.

| Day | Feature | What to build |
|-----|---------|---------------|
| 1 | **MVP** | This version: CRUD, pipeline, filters, stats, follow-ups, localStorage. |
| 2 | **Status charts** (done) | A small bar/donut chart of applications per status (pure CSS/SVG, no chart library). |
| 3 | **CSV export** (done) | "Export CSV" button that downloads all applications as a spreadsheet-ready file. |
| 4 | **Sort options** (done) | Sort the list by date applied, company A–Z, or follow-up date. |
| 5 | **Interview prep notes** (done) | A per-application checklist (company research, questions to ask, thank-you note sent). |
| 6 | **Salary insights** (done) | Average / min / max salary stats for the roles you applied to, on the dashboard. |
| 7 | **Deadline reminders** (done) | A "due this week" section listing follow-ups due in the next 7 days. |
| 8 | **Duplicate check** (done) | Warn when adding a company + role that already exists. |
| 9 | **Dark mode** (done) | A theme toggle (light/dark) persisted in localStorage. |
| 10 | **Search history** (done) | Remember the last 5 searches; one click to re-run them. |
| 11 | **Backup & restore** (done) | Download all applications as JSON and restore by merging, skipping duplicates. |
| 12 | **Quick follow-up actions** (done) | "Followed up — next in 7 days" and "Snooze 3 days" buttons on each card. |
| 13 | **Weekly goal** (done) | A rolling 7-day application goal with a progress bar; the target is adjustable and saved in localStorage. |
| 14 | **Application activity** (done) | A 14-day activity strip with per-day counts and the current application streak. |
| 15 | **Waiting longest** (done) | Applications still in Applied/Screening 5+ days after applying, longest wait first, with a one-tap followed-up action. |
| 16 | **Pipeline conversion** (done) | Stage-by-stage conversion counts and rates for real applications. |
| 17 | **Supabase sync** (done) | Add Supabase (free tier) as an optional cloud store; keep localStorage as the offline fallback. |
| 18 | **Auth** | Supabase Auth (GitHub login) so the tracker works across devices. |
| 19 | **Email reminders** | A daily email digest of due follow-ups (Supabase Edge Function + Resend free tier). |
| 20 | **Shareable stats** | A public "job search in numbers" share card (total applied, interviews, offers) as an image. |

## Contributing

This is a personal project built in public. Suggestions and pull requests are
welcome — please keep changes small and focused, one feature per PR.
