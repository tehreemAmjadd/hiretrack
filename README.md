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
- **Follow-up tracking** — a next follow-up date per application; overdue
  follow-ups are highlighted and counted in an alert banner.
- **Sample data** — three clearly fictional applications ship with the app so
  the UI is demonstrable on first run. Delete any (or all) of them.
- **Private by design** — everything is stored in your browser (localStorage).
  No account, no backend, no database, no API keys.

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

Production build:

```bash
npm run build
npm run start
```

## Deploy on Vercel

1. Push this repo to GitHub.
2. On [vercel.com](https://vercel.com/new), import the repo (framework: Next.js).
3. Deploy — no environment variables needed.

## 14-day roadmap (one feature per day, one commit each)

Ship one row per day. Each row is a single focused commit — keep the app green
and working after every one.

| Day | Feature | What to build |
|-----|---------|---------------|
| 1 | **MVP** | This version: CRUD, pipeline, filters, stats, follow-ups, localStorage. |
| 2 | **Status charts** | A small bar/donut chart of applications per status (pure CSS/SVG, no chart library). |
| 3 | **CSV export** | "Export CSV" button that downloads all applications as a spreadsheet-ready file. |
| 4 | **Sort options** | Sort the list by date applied, company A–Z, or follow-up date. |
| 5 | **Interview prep notes** | A per-application checklist (company research, questions to ask, thank-you note sent). |
| 6 | **Salary insights** | Average / min / max salary stats for the roles you applied to, on the dashboard. |
| 7 | **Deadline reminders** | A "due this week" section listing follow-ups due in the next 7 days. |
| 8 | **Duplicate check** | Warn when adding a company + role that already exists. |
| 9 | **Dark mode** | A theme toggle (light/dark) persisted in localStorage. |
| 10 | **Search history** | Remember the last 5 searches; one click to re-run them. |
| 11 | **Supabase sync** | Add Supabase (free tier) as an optional cloud store; keep localStorage as the offline fallback. |
| 12 | **Auth** | Supabase Auth (GitHub login) so the tracker works across devices. |
| 13 | **Email reminders** | A daily email digest of due follow-ups (Supabase Edge Function + Resend free tier). |
| 14 | **Shareable stats** | A public "job search in numbers" share card (total applied, interviews, offers) as an image. |

## Contributing

This is a personal project built in public. Suggestions and pull requests are
welcome — please keep changes small and focused, one feature per PR.
