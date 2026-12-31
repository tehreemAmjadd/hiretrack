"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import StatusCharts, { type StatusCount } from "./StatusCharts";
/* Day 17 — optional Supabase cloud sync (see lib/supabaseSync.ts).
   Without the env vars these are no-ops and localStorage rules alone. */
import {
  fetchApplications,
  getCurrentUser,
  isSupabaseConfigured,
  onAuthChange,
  pushApplications,
  signInWithGitHub,
  signOut,
  type AuthUser,
} from "../lib/supabaseSync";

/* ---------------- types ---------------- */

const STATUSES = [
  "Wishlist",
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
] as const;

type Status = (typeof STATUSES)[number];

const JOB_TYPES = ["Remote", "Hybrid", "On-site"] as const;

type JobType = (typeof JOB_TYPES)[number];

/* Day 4 — sort options. "newest" is the previous default behaviour. */
const SORT_OPTIONS = ["newest", "oldest", "company", "followup"] as const;

type SortOption = (typeof SORT_OPTIONS)[number];

/* Day 5 — interview prep checklist. One flag per prep step. */
interface InterviewPrep {
  research: boolean;
  questions: boolean;
  thankYou: boolean;
}

const PREP_ITEMS: { key: keyof InterviewPrep; label: string }[] = [
  { key: "research", label: "Company research done" },
  { key: "questions", label: "Questions to ask prepared" },
  { key: "thankYou", label: "Thank-you note sent" },
];

interface Application {
  id: string;
  company: string;
  role: string;
  location: string;
  jobType: JobType;
  salary: string;
  status: Status;
  dateApplied: string;
  followUpDate: string;
  jobLink: string;
  notes: string;
  createdAt: number;
  prep: InterviewPrep;
  isSample?: boolean;
}

interface Draft {
  company: string;
  role: string;
  location: string;
  jobType: JobType;
  salary: string;
  status: Status;
  dateApplied: string;
  followUpDate: string;
  jobLink: string;
  notes: string;
}

/* ---------------- constants ---------------- */

const STORAGE_KEY = "hiretrack:applications:v1";
/* Day 9 — theme preference lives beside the application data. */
const THEME_KEY = "hiretrack:theme:v1";
type Theme = "light" | "dark";
/* Day 10 — the last few searches, remembered beside the other data. */
const SEARCH_HISTORY_KEY = "hiretrack:search-history:v1";
const MAX_SEARCH_HISTORY = 5;
/* Day 13 — weekly application goal, remembered beside the other data. */
const WEEKLY_GOAL_KEY = "hiretrack:weekly-goal:v1";
const DEFAULT_WEEKLY_GOAL = 5;

const STATUS_CLASS: Record<Status, string> = {
  Wishlist: "badge-wishlist",
  Applied: "badge-applied",
  Screening: "badge-screening",
  Interview: "badge-interview",
  Offer: "badge-offer",
  Rejected: "badge-rejected",
};

const EMPTY_PREP: InterviewPrep = {
  research: false,
  questions: false,
  thankYou: false,
};

/* Older saved data predates the prep checklist: fill in missing flags
   instead of resetting the application. */
function normalizePrep(prep: unknown): InterviewPrep {
  const p = (prep ?? {}) as Partial<InterviewPrep>;
  return {
    research: p.research === true,
    questions: p.questions === true,
    thankYou: p.thankYou === true,
  };
}

/* Day 11 — validate one entry from a backup file. Anything that does not
   look like an application is dropped; missing fields get safe defaults
   instead of rejecting the whole restore. */
function normalizeImported(raw: unknown): Application | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const company = str(a.company).trim();
  const role = str(a.role).trim();
  if (!company || !role) return null;
  return {
    id: str(a.id) || newId(),
    company,
    role,
    location: str(a.location),
    jobType: (JOB_TYPES as readonly string[]).includes(str(a.jobType))
      ? (str(a.jobType) as JobType)
      : "Remote",
    salary: str(a.salary),
    status: (STATUSES as readonly string[]).includes(str(a.status))
      ? (str(a.status) as Status)
      : "Wishlist",
    dateApplied: str(a.dateApplied),
    followUpDate: str(a.followUpDate),
    jobLink: str(a.jobLink),
    notes: str(a.notes),
    createdAt: typeof a.createdAt === "number" ? a.createdAt : Date.now(),
    prep: normalizePrep(a.prep),
  };
}

const SEED: Application[] = [
  {
    id: "seed-1",
    company: "Northwind Labs",
    role: "Frontend Developer",
    location: "Remote — Worldwide",
    jobType: "Remote",
    salary: "$70,000 – $90,000",
    status: "Applied",
    dateApplied: "2026-12-05",
    followUpDate: "2026-12-12",
    jobLink: "https://northwindlabs.example.com/careers",
    notes: "Recruiter reached out on LinkedIn. Asked for portfolio and GitHub links.",
    createdAt: 1,
    prep: { ...EMPTY_PREP },
    isSample: true,
  },
  {
    id: "seed-2",
    company: "Bluepeak Studio",
    role: "Full-Stack Developer",
    location: "Berlin, Germany",
    jobType: "Hybrid",
    salary: "$80,000 – $110,000",
    status: "Interview",
    dateApplied: "2026-12-01",
    followUpDate: "2026-12-06",
    jobLink: "https://bluepeak.example.com/jobs",
    notes: "Second-round interview booked. Prepare a system-design walkthrough.",
    createdAt: 2,
    prep: { research: true, questions: true, thankYou: false },
    isSample: true,
  },
  {
    id: "seed-3",
    company: "Cloudhaven",
    role: "Backend Developer (Node.js)",
    location: "Remote — Europe",
    jobType: "Remote",
    salary: "$90,000 – $120,000",
    status: "Screening",
    dateApplied: "2026-12-07",
    followUpDate: "2026-12-15",
    jobLink: "",
    notes: "Take-home task received — API plus tests. Due in four days.",
    createdAt: 3,
    prep: { ...EMPTY_PREP },
    isSample: true,
  },
];

const EMPTY_DRAFT = (today: string): Draft => ({
  company: "",
  role: "",
  location: "",
  jobType: "Remote",
  salary: "",
  status: "Applied",
  dateApplied: today,
  followUpDate: "",
  jobLink: "",
  notes: "",
});

/* ---------------- helpers ---------------- */

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDate(iso: string): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[(m || 1) - 1]} ${d}, ${y}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / 86400000);
}

/* Day 12 — shift an ISO date by whole days (UTC math, so month and
   year boundaries and DST never skew the result). */
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ---------------- Day 8 — duplicate check ---------------- */

/* Compare trimmed, lower-cased company + role, so "Northwind Labs" and
   "  northwind labs " count as the same company. The application being
   edited is excluded, so saving an edit without changing company/role
   never warns about itself. Returns the first match, or null. */
function findDuplicate(
  apps: Application[],
  company: string,
  role: string,
  excludeId: string | null,
): Application | null {
  const c = company.trim().toLowerCase();
  const r = role.trim().toLowerCase();
  if (!c || !r) return null;
  return (
    apps.find(
      (a) =>
        a.id !== excludeId &&
        a.company.trim().toLowerCase() === c &&
        a.role.trim().toLowerCase() === r,
    ) ?? null
  );
}

/* ---------------- Day 6 — salary insights ---------------- */

/* A salary string may be a single figure ("$90,000"), a range
   ("$70,000 – $90,000"), or something unparseable ("Negotiable").
   Numbers may carry commas or a "k" suffix ("70k"). Returns the range
   ends plus the currency prefix (e.g. "$", "PKR"), or null when no
   number can be read. */
interface SalaryRange {
  low: number;
  high: number;
  currency: string;
}

function parseSalaryRange(salary: string): SalaryRange | null {
  const trimmed = salary.trim();
  if (!trimmed) return null;
  const matches = [...trimmed.matchAll(/(\d[\d,]*\.?\d*)\s*([kK])?/g)];
  if (matches.length === 0) return null;
  const values = matches.map((m) => {
    const num = parseFloat(m[1].replace(/,/g, ""));
    return m[2] ? num * 1000 : num;
  });
  if (values.some((v) => !Number.isFinite(v))) return null;
  /* Currency: the non-digit text before the first number, e.g. "$" or "PKR". */
  const currency = trimmed
    .slice(0, matches[0].index ?? 0)
    .replace(/[–—\-\s]+$/, "")
    .trim();
  return {
    low: Math.min(...values),
    high: Math.max(...values),
    currency,
  };
}

function fmtMoney(value: number, currency: string): string {
  const num = Math.round(value).toLocaleString("en-US");
  if (!currency) return num;
  /* Symbol currencies hug the number ("$95,000"); word currencies
     take a space ("PKR 150,000"). */
  return currency.length === 1 ? `${currency}${num}` : `${currency} ${num}`;
}

/* ---------------- icons (inline SVG, no emojis) ---------------- */

function Icon({
  children,
  size = 18,
}: {
  children: React.ReactNode;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const IconBriefcase = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="2" y="7" width="20" height="14" rx="2" />
    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
  </Icon>
);

const IconPlus = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </Icon>
);

const IconDownload = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Icon>
);

const IconUpload = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 16V4" />
    <path d="m6 10 6-6 6 6" />
    <path d="M4 20h16" />
  </Icon>
);

const IconSearch = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </Icon>
);

const IconCalendar = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4" />
    <path d="M8 2v4" />
    <path d="M3 10h18" />
  </Icon>
);

const IconPin = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </Icon>
);

const IconBanknote = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <circle cx="12" cy="12" r="2" />
    <path d="M6 12h.01M18 12h.01" />
  </Icon>
);

const IconLink = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </Icon>
);

const IconPencil = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </Icon>
);

const IconTrash = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Icon>
);

const IconX = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icon>
);

const IconCheck = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M20 6 9 17l-5-5" />
  </Icon>
);

const IconClock = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </Icon>
);

const IconTarget = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </Icon>
);

const IconTrending = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="m22 7-8.5 8.5-5-5L2 17" />
    <path d="M16 7h6v6" />
  </Icon>
);

const IconAlert = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </Icon>
);

const IconTrophy = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="8" r="6" />
    <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
  </Icon>
);

const IconXCircle = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="m15 9-6 6" />
    <path d="m9 9 6 6" />
  </Icon>
);

const IconInbox = ({ size = 30 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
  </Icon>
);

const IconChevron = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);

/* Day 9 — theme toggle icons. */
const IconMoon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </Icon>
);

const IconSun = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2" />
    <path d="M12 20v2" />
    <path d="m4.93 4.93 1.41 1.41" />
    <path d="m17.66 17.66 1.41 1.41" />
    <path d="M2 12h2" />
    <path d="M20 12h2" />
    <path d="m6.34 17.66-1.41 1.41" />
    <path d="m19.07 4.93-1.41 1.41" />
  </Icon>
);

/* ---------------- page ---------------- */

export default function Home() {
  const [apps, setApps] = useState<Application[]>(SEED);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState("");
  /* Day 10 — recent searches, newest first, one click to re-run. */
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<Status | "All">("All");
  const [typeFilter, setTypeFilter] = useState<JobType | "All">("All");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => EMPTY_DRAFT(""));
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  /* Day 8 — the existing application that matches the draft's company +
     role, shown as a warn-and-confirm inside the modal (never a block). */
  const [duplicate, setDuplicate] = useState<Application | null>(null);
  /* Day 5 — which application's interview prep checklist is expanded. */
  const [expandedPrepId, setExpandedPrepId] = useState<string | null>(null);
  /* "today" is set after mount: reading the clock during render breaks prerendering. */
  const [today, setToday] = useState("");
  /* Day 9 — starts light for prerendering; the saved/system choice is
     applied on mount (layout.tsx also sets it before first paint). */
  const [theme, setTheme] = useState<Theme>("light");
  /* Day 11 — backup restore feedback + the hidden file picker. */
  const [backupNotice, setBackupNotice] = useState("");
  const [followUpNotice, setFollowUpNotice] = useState("");
  /* Day 13 — applications to send in any rolling 7-day window. */
  const [weeklyGoal, setWeeklyGoal] = useState(DEFAULT_WEEKLY_GOAL);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  /* Day 17 — cloud sync status for the header indicator:
     "off" = no env vars, localStorage only. "loading" = first cloud
     read still running. "on" = cloud and app agree. "error" = the
     cloud could not be reached; local data is kept, nothing is lost. */
  const [syncStatus, setSyncStatus] = useState<
    "off" | "signedout" | "loading" | "on" | "error"
  >(isSupabaseConfigured ? "signedout" : "off");
  /* Day 18 — who is signed in with GitHub (null = signed out).
     Cloud sync only runs while someone is signed in; signed out,
     HireTrack is the Day 16 localStorage-only app. */
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  /* Pushes stay locked until the first cloud read has finished, so the
     seed/local list can never overwrite the cloud before we have seen it. */
  const [cloudReady, setCloudReady] = useState(false);
  const appsRef = useRef<Application[]>(apps);
  appsRef.current = apps;

  /* Load from localStorage once, after mount (avoids hydration mismatch).
     Runs in a timeout callback so state updates happen outside the effect body. */
  useEffect(() => {
    const id = window.setTimeout(() => {
      setToday(todayStr());
      /* Day 9 — saved theme wins; otherwise follow the system. */
      try {
        const saved = window.localStorage.getItem(THEME_KEY);
        const initial: Theme =
          saved === "dark" || saved === "light"
            ? saved
            : window.matchMedia("(prefers-color-scheme: dark)").matches
              ? "dark"
              : "light";
        setTheme(initial);
        document.documentElement.dataset.theme = initial;
      } catch {
        /* Storage unavailable: stay on the light theme. */
      }
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Application[];
          if (Array.isArray(parsed)) {
            /* Day 5 — older saves have no prep field; normalize instead of dropping them. */
            setApps(
              parsed.map((a) => ({ ...a, prep: normalizePrep(a.prep) })),
            );
          }
        }
      } catch {
        /* Corrupt storage: keep the seed data. */
      }
      /* Day 10 — restore recent searches; keep only clean strings. */
      try {
        const rawHistory = window.localStorage.getItem(SEARCH_HISTORY_KEY);
        if (rawHistory) {
          const parsedHistory = JSON.parse(rawHistory) as unknown;
          if (Array.isArray(parsedHistory)) {
            setSearchHistory(
              parsedHistory
                .filter((item): item is string => typeof item === "string")
                .map((item) => item.trim())
                .filter(Boolean)
                .slice(0, MAX_SEARCH_HISTORY),
            );
          }
        }
      } catch {
        /* Corrupt storage: start with no search history. */
      }
      /* Day 13 — restore the weekly goal; ignore anything out of range. */
      try {
        const savedGoal = Number(window.localStorage.getItem(WEEKLY_GOAL_KEY));
        if (Number.isInteger(savedGoal) && savedGoal >= 1 && savedGoal <= 30) {
          setWeeklyGoal(savedGoal);
        }
      } catch {
        /* Corrupt storage: keep the default goal. */
      }
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  /* Persist every change, but only after the first load. */
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(apps));
    } catch {
      /* Storage full or unavailable: data still lives in memory. */
    }
  }, [apps, loaded]);

  /* Day 18 — track GitHub sign-in state. getCurrentUser covers the
     stored session on load; onAuthChange covers the login redirect
     landing back here and sign-outs. */
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    void getCurrentUser().then(setAuthUser);
    return onAuthChange((user) => {
      setAuthUser(user);
      if (!user) {
        /* Signed out: lock pushes again, keep the local list as-is. */
        setCloudReady(false);
        setSyncStatus("signedout");
      }
    });
  }, []);

  /* Day 17/18 — first cloud read, once local data is in AND a user
     is signed in (RLS only serves that user's own rows).
     Cloud has rows  -> cloud wins (it is the shared copy).
     Cloud is empty  -> first run: upload the local list as-is.
     Cloud fails     -> keep local data, show "Sync error", stay locked
                        so a later edit cannot half-overwrite anything. */
  useEffect(() => {
    if (!loaded || !isSupabaseConfigured || !authUser) return;
    setSyncStatus("loading");
    let cancelled = false;
    void (async () => {
      const cloud = await fetchApplications();
      if (cancelled) return;
      if (cloud === null) {
        setSyncStatus("error");
        return;
      }
      if (cloud.length > 0) {
        /* Cloud rows go through the same validation as a restored
           backup (Day 11); only the sample flag is re-attached after. */
        const cleaned = cloud
          .map((row): Application | null => {
            const app = normalizeImported(row);
            return app ? { ...app, isSample: row.isSample === true } : null;
          })
          .filter((a): a is Application => a !== null);
        if (cleaned.length > 0) setApps(cleaned);
        setCloudReady(true);
        setSyncStatus("on");
        return;
      }
      const uploaded = await pushApplications(appsRef.current, authUser.id);
      if (cancelled) return;
      if (uploaded) {
        setCloudReady(true);
        setSyncStatus("on");
      } else {
        setSyncStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded, authUser]);

  /* Day 17 — push later changes to the cloud, debounced so typing in a
     form or tapping checklist boxes sends one request, not twenty.
     localStorage above already saved instantly; this is the slow copy. */
  useEffect(() => {
    if (!cloudReady || !authUser) return;
    const id = window.setTimeout(() => {
      void pushApplications(appsRef.current, authUser.id).then((ok) =>
        setSyncStatus(ok ? "on" : "error"),
      );
    }, 800);
    return () => window.clearTimeout(id);
  }, [apps, cloudReady, authUser]);

  /* Close the modal with Escape. */
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  /* Day 9 — flip the theme, apply it to <html>, and remember it. */
  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* Storage unavailable: the theme still applies for this session. */
    }
  };

  /* Day 10 — remember a finished search (Enter or leaving the field),
     never every keystroke. Newest first, duplicates move to the front,
     and only the last five are kept. */
  const rememberSearch = (value: string) => {
    const term = value.trim();
    if (term.length < 2) return;
    setSearchHistory((prev) => {
      const next = [
        term,
        ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase()),
      ].slice(0, MAX_SEARCH_HISTORY);
      try {
        window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* Storage unavailable: history still works for this session. */
      }
      return next;
    });
  };

  const clearSearchHistory = () => {
    setSearchHistory([]);
    try {
      window.localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch {
      /* Storage unavailable: the in-memory list is already cleared. */
    }
  };

  const stats = useMemo(() => {
    const total = apps.length;
    const interviews = apps.filter((a) => a.status === "Interview").length;
    const offers = apps.filter((a) => a.status === "Offer").length;
    const rejected = apps.filter((a) => a.status === "Rejected").length;
    const applied = apps.filter((a) => a.status !== "Wishlist").length;
    const responded = apps.filter((a) =>
      ["Screening", "Interview", "Offer", "Rejected"].includes(a.status),
    ).length;
    const responseRate = applied > 0 ? Math.round((responded / applied) * 100) : 0;
    return { total, interviews, offers, rejected, responseRate };
  }, [apps]);

  const overdue = useMemo(
    () =>
      apps.filter(
        (a) =>
          a.followUpDate &&
          a.followUpDate < today &&
          a.status !== "Offer" &&
          a.status !== "Rejected",
      ),
    [apps, today],
  );

  /* Day 7 — deadline reminders. Follow-ups due from today through the
     next 7 days, soonest first. Closed applications (Offer / Rejected)
     need no follow-up; overdue ones already surface in the alert banner. */
  const dueThisWeek = useMemo(() => {
    if (!today) return [];
    return apps
      .filter((a) => {
        if (!a.followUpDate) return false;
        if (a.status === "Offer" || a.status === "Rejected") return false;
        const diff = daysBetween(today, a.followUpDate);
        return diff >= 0 && diff <= 7;
      })
      .sort((a, b) => {
        if (a.followUpDate !== b.followUpDate) {
          return a.followUpDate < b.followUpDate ? -1 : 1;
        }
        return a.dateApplied < b.dateApplied ? 1 : -1;
      });
  }, [apps, today]);

  /* Day 13 — weekly goal progress. Counts real applications (never the
     sample rows, never Wishlist) whose date applied falls in the last
     7 days including today, so the window rolls forward every day. */
  const appliedThisWeek = useMemo(() => {
    if (!today) return 0;
    return apps.filter((a) => {
      if (a.isSample || a.status === "Wishlist" || !a.dateApplied) return false;
      const diff = daysBetween(a.dateApplied, today);
      return diff >= 0 && diff <= 6;
    }).length;
  }, [apps, today]);

  /* Day 14 — application activity, last 14 days. Same counting rule as
     the weekly goal (real applications only, never sample rows or
     Wishlist), one bucket per day, oldest first. The streak counts
     consecutive active days ending today — or yesterday, so it does
     not reset to zero just because today has no application yet. */
  const activity = useMemo(() => {
    if (!today) return { days: [], streak: 0, total: 0 };
    const counts = new Map<string, number>();
    for (const a of apps) {
      if (a.isSample || a.status === "Wishlist" || !a.dateApplied) continue;
      counts.set(a.dateApplied, (counts.get(a.dateApplied) ?? 0) + 1);
    }
    const days = Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i - 13);
      return { date, count: counts.get(date) ?? 0 };
    });
    let streak = 0;
    let cursor = (counts.get(today) ?? 0) > 0 ? today : addDays(today, -1);
    while ((counts.get(cursor) ?? 0) > 0) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return { days, streak, total: days.reduce((sum, d) => sum + d.count, 0) };
  }, [apps, today]);

  /* Day 15 — waiting longest. Real applications still sitting in
     Applied or Screening 5+ days after applying, longest wait first,
     so a quiet application never gets forgotten. Sample rows never
     count, matching the weekly goal and activity rules. */
  const waitingLongest = useMemo(() => {
    if (!today) return [];
    return apps
      .filter(
        (a) =>
          !a.isSample &&
          (a.status === "Applied" || a.status === "Screening") &&
          a.dateApplied &&
          daysBetween(a.dateApplied, today) >= 5,
      )
      .map((a) => ({ app: a, waiting: daysBetween(a.dateApplied, today) }))
      .sort((x, y) => y.waiting - x.waiting)
      .slice(0, 5);
  }, [apps, today]);

  /* Day 16 — pipeline conversion. Real applications only (never sample
     rows, never Wishlist). Current status implies the stages reached:
     Screening/Interview/Offer passed the earlier stages. Rejected counts
     as applied only, since the stage it reached is not recorded. */
  const pipeline = useMemo(() => {
    const real = apps.filter((a) => !a.isSample && a.status !== "Wishlist");
    const reached = (stages: Status[]) =>
      real.filter((a) => stages.includes(a.status)).length;
    const applied = real.length;
    const stages = [
      { label: "Applied", count: applied },
      { label: "Screening", count: reached(["Screening", "Interview", "Offer"]) },
      { label: "Interview", count: reached(["Interview", "Offer"]) },
      { label: "Offer", count: reached(["Offer"]) },
    ];
    return stages.map((stage) => ({
      ...stage,
      rate: applied === 0 ? 0 : Math.round((stage.count / applied) * 100),
    }));
  }, [apps]);

  const changeWeeklyGoal = (next: number) => {
    const clamped = Math.min(30, Math.max(1, next));
    setWeeklyGoal(clamped);
    try {
      window.localStorage.setItem(WEEKLY_GOAL_KEY, String(clamped));
    } catch {
      /* Storage unavailable: the goal still applies for this session. */
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps
      .filter((a) => (statusFilter === "All" ? true : a.status === statusFilter))
      .filter((a) => (typeFilter === "All" ? true : a.jobType === typeFilter))
      .filter((a) =>
        q === ""
          ? true
          : `${a.company} ${a.role}`.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        /* Tie-break shared by every option: date applied, newest first. */
        const dateAppliedDesc =
          a.dateApplied !== b.dateApplied
            ? a.dateApplied < b.dateApplied
              ? 1
              : -1
            : b.createdAt - a.createdAt;
        switch (sortBy) {
          case "oldest":
            if (a.dateApplied !== b.dateApplied) {
              return a.dateApplied < b.dateApplied ? -1 : 1;
            }
            return b.createdAt - a.createdAt;
          case "company": {
            const cmp = a.company
              .toLowerCase()
              .localeCompare(b.company.toLowerCase());
            return cmp !== 0 ? cmp : dateAppliedDesc;
          }
          case "followup": {
            /* No follow-up date sorts last. */
            if (!a.followUpDate && !b.followUpDate) return dateAppliedDesc;
            if (!a.followUpDate) return 1;
            if (!b.followUpDate) return -1;
            if (a.followUpDate !== b.followUpDate) {
              return a.followUpDate < b.followUpDate ? -1 : 1;
            }
            return dateAppliedDesc;
          }
          case "newest":
          default:
            return dateAppliedDesc;
        }
      });
  }, [apps, search, statusFilter, typeFilter, sortBy]);

  const statusCounts = useMemo(() => {
    const counts = new Map<Status, number>();
    for (const s of STATUSES) counts.set(s, 0);
    for (const a of apps) counts.set(a.status, (counts.get(a.status) ?? 0) + 1);
    return counts;
  }, [apps]);

  /* Chart data: one row per status, in pipeline order, zero counts included. */
  const chartData: StatusCount[] = useMemo(
    () => STATUSES.map((s) => ({ status: s, count: statusCounts.get(s) ?? 0 })),
    [statusCounts],
  );

  /* Day 6 — salary insights. For each application with a parseable salary,
     the range midpoint feeds the average; min and max come from the range
     ends. Applications with an empty or unparseable salary are excluded
     and counted as such. A currency is shown only when every parseable
     salary agrees on it; mixed currencies are shown as plain numbers. */
  const salaryStats = useMemo(() => {
    const ranges: SalaryRange[] = [];
    let without = 0;
    for (const a of apps) {
      const parsed = parseSalaryRange(a.salary);
      if (parsed) ranges.push(parsed);
      else without += 1;
    }
    if (ranges.length === 0) {
      return {
        count: 0,
        total: apps.length,
        without,
        average: 0,
        min: 0,
        max: 0,
        currency: "",
        mixedCurrency: false,
      };
    }
    const midpoints = ranges.map((r) => (r.low + r.high) / 2);
    const average =
      midpoints.reduce((sum, v) => sum + v, 0) / midpoints.length;
    const min = Math.min(...ranges.map((r) => r.low));
    const max = Math.max(...ranges.map((r) => r.high));
    const mixedCurrency = ranges.some((r) => r.currency !== ranges[0].currency);
    return {
      count: ranges.length,
      total: apps.length,
      without,
      average,
      min,
      max,
      currency: mixedCurrency ? "" : ranges[0].currency,
      mixedCurrency,
    };
  }, [apps]);

  function openAdd() {
    setEditingId(null);
    setDraft(EMPTY_DRAFT(todayStr()));
    setFormError("");
    setDuplicate(null);
    setModalOpen(true);
  }

  function openEdit(app: Application) {
    setEditingId(app.id);
    setDraft({
      company: app.company,
      role: app.role,
      location: app.location,
      jobType: app.jobType,
      salary: app.salary,
      status: app.status,
      dateApplied: app.dateApplied,
      followUpDate: app.followUpDate,
      jobLink: app.jobLink,
      notes: app.notes,
    });
    setFormError("");
    setDuplicate(null);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError("");
    setDuplicate(null);
  }

  /* Trim the free-text fields once, for both the check and the save. */
  function cleanDraft(): Draft {
    return {
      ...draft,
      company: draft.company.trim(),
      role: draft.role.trim(),
      location: draft.location.trim(),
      salary: draft.salary.trim(),
      jobLink: draft.jobLink.trim(),
      notes: draft.notes.trim(),
    };
  }

  function saveApplication() {
    if (draft.company.trim() === "" || draft.role.trim() === "") {
      setFormError("Company and role are required.");
      return;
    }
    const clean = cleanDraft();
    /* Day 8 — warn when this company + role already exists, but never
       block the save: show the warning and wait for the user's call. */
    const match = findDuplicate(apps, clean.company, clean.role, editingId);
    if (match) {
      setDuplicate(match);
      return;
    }
    performSave(clean);
  }

  /* "Add anyway" from the duplicate warning calls this directly,
     bypassing the check — the user has already seen the match. */
  function performSave(clean: Draft) {
    if (editingId) {
      setApps((prev) =>
        prev.map((a) => (a.id === editingId ? { ...a, ...clean, isSample: false } : a)),
      );
    } else {
      setApps((prev) => [
        ...prev,
        { ...clean, id: newId(), createdAt: Date.now(), prep: { ...EMPTY_PREP } },
      ]);
    }
    closeModal();
  }

  function deleteApplication(id: string) {
    setApps((prev) => prev.filter((a) => a.id !== id));
    setConfirmDeleteId(null);
  }

  /* Day 5 — flip one interview-prep checkbox. Persists via the apps effect. */
  function togglePrep(id: string, key: keyof InterviewPrep) {
    setApps((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, prep: { ...normalizePrep(a.prep), [key]: !normalizePrep(a.prep)[key] } }
          : a,
      ),
    );
  }

  /* Day 3 — CSV export: downloads the currently visible (filtered) list,
     which is every application when no filter or search is active.
     Values are escaped per RFC 4180; a BOM keeps Excel reading UTF-8. */
  function exportCsv() {
    const headers = [
      "Company",
      "Role",
      "Location",
      "Job Type",
      "Salary",
      "Status",
      "Date Applied",
      "Follow-up Date",
      "Job Link",
      "Notes",
    ];
    const escapeCell = (value: string) =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    const rows = filtered.map((a) =>
      [
        a.company,
        a.role,
        a.location,
        a.jobType,
        a.salary,
        a.status,
        a.dateApplied,
        a.followUpDate,
        a.jobLink,
        a.notes,
      ]
        .map(escapeCell)
        .join(","),
    );
    const csv = `\uFEFF${[headers.join(","), ...rows].join("\r\n")}\r\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hiretrack-applications-${todayStr()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  /* Day 11 — full JSON backup of every application (not just the filtered
     view): localStorage is the only store, so this file is the safety net
     if browser data is cleared or she moves to another device. */
  function exportBackup() {
    const payload = {
      app: "hiretrack",
      version: 1,
      exportedAt: new Date().toISOString(),
      applications: apps,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hiretrack-backup-${todayStr()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBackupNotice(
      `Backup downloaded — ${apps.length} application${apps.length === 1 ? "" : "s"} saved to the file.`,
    );
  }

  /* Day 11 — restore merges instead of replacing: entries whose company +
     role already exist are skipped, so importing twice changes nothing. */
  async function importBackup(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : (parsed as { applications?: unknown })?.applications;
      if (!Array.isArray(list)) {
        setBackupNotice("That file is not a HireTrack backup — nothing was imported.");
        return;
      }
      const incoming = list
        .map(normalizeImported)
        .filter((a): a is Application => a !== null);
      if (incoming.length === 0) {
        setBackupNotice("No valid applications found in that file — nothing was imported.");
        return;
      }
      const key = (a: Application) =>
        `${a.company.trim().toLowerCase()}|${a.role.trim().toLowerCase()}`;
      const existing = new Set(apps.map(key));
      const fresh = incoming.filter((a) => !existing.has(key(a)));
      if (fresh.length > 0) setApps((prev) => [...fresh, ...prev]);
      const skipped = incoming.length - fresh.length;
      setBackupNotice(
        `Imported ${fresh.length} application${fresh.length === 1 ? "" : "s"}` +
          (skipped > 0 ? `, skipped ${skipped} already tracked.` : "."),
      );
    } catch {
      setBackupNotice("Could not read that file — nothing was imported.");
    }
  }

  /* Day 12 — one-tap follow-up actions, so acting on a due follow-up
     never means opening the edit form just to move a date.
     "Followed up" schedules the next nudge a week from today;
     "Snooze" pushes the current date out by 3 days (from today when
     it is already overdue, so a snooze always lands in the future). */
  function markFollowedUp(app: Application) {
    const next = addDays(todayStr(), 7);
    setApps((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, followUpDate: next } : a)),
    );
    setFollowUpNotice(
      `Followed up with ${app.company} — next follow-up set for ${fmtDate(next)}.`,
    );
  }

  function snoozeFollowUp(app: Application) {
    const base =
      app.followUpDate && app.followUpDate > todayStr()
        ? app.followUpDate
        : todayStr();
    const next = addDays(base, 3);
    setApps((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, followUpDate: next } : a)),
    );
    setFollowUpNotice(
      `${app.company} follow-up snoozed to ${fmtDate(next)}.`,
    );
  }

  function followUpText(app: Application): { text: string; cls: string } {
    if (!app.followUpDate) {
      return { text: "No follow-up scheduled", cls: "followup none" };
    }
    if (!today) {
      return { text: `Follow up on ${fmtDate(app.followUpDate)}`, cls: "followup" };
    }
    const diff = daysBetween(today, app.followUpDate);
    if (diff < 0) {
      const days = Math.abs(diff);
      return {
        text: `Follow-up overdue by ${days} ${days === 1 ? "day" : "days"} — ${fmtDate(app.followUpDate)}`,
        cls: "followup overdue",
      };
    }
    if (diff === 0) {
      return { text: "Follow up today", cls: "followup" };
    }
    if (diff === 1) {
      return { text: "Follow up tomorrow", cls: "followup" };
    }
    return {
      text: `Follow up in ${diff} days — ${fmtDate(app.followUpDate)}`,
      cls: "followup",
    };
  }

  return (
    <main className="shell">
      {/* ---------- header ---------- */}
      <header className="header">
        <div className="brand">
          <div className="logo" aria-hidden="true">
            <IconTarget size={28} />
          </div>
          <div>
            <h1>
              Hire<span>Track</span>
            </h1>
            <p>Your job search, organized.</p>
          </div>
        </div>
        <div className="header-actions">
          {/* Day 17 — is the cloud copy on, and is it healthy? */}
          <span
            className={`sync-status sync-${syncStatus}`}
            role="status"
            title={
              syncStatus === "off"
                ? "Supabase is not configured: data lives in this browser only"
                : syncStatus === "signedout"
                    ? "Sign in with GitHub to sync across devices"
                    : syncStatus === "loading"
                      ? "Checking the cloud copy"
                  : syncStatus === "on"
                    ? "Applications sync to Supabase; localStorage is the offline cache"
                    : "Cloud unreachable: your local data is safe in this browser"
            }
          >
            <span className="sync-dot" aria-hidden="true" />
            {syncStatus === "off"
              ? "Cloud sync off"
              : syncStatus === "signedout"
                ? "Signed out"
                : syncStatus === "loading"
                  ? "Syncing"
                  : syncStatus === "on"
                    ? "Cloud sync on"
                    : "Sync error"}
          </span>
          {/* Day 18 — GitHub login. Only shown when Supabase is
              configured; without env vars there is nothing to sign
              in to and the app stays local-only. */}
          {isSupabaseConfigured &&
            (authUser ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void signOut()}
                title={`Signed in as ${authUser.label}. Click to sign out; your local data stays in this browser.`}
              >
                {authUser.label} · Sign out
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void signInWithGitHub()}
                title="Sign in with GitHub so your applications sync across devices"
              >
                Sign in with GitHub
              </button>
            ))}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            title={
              filtered.length === 0
                ? "Nothing to export"
                : `Download ${filtered.length} application${filtered.length === 1 ? "" : "s"} as CSV`
            }
          >
            <IconDownload size={18} />
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={exportBackup}
            disabled={apps.length === 0}
            title="Download a full JSON backup of every application"
          >
            <IconDownload size={18} />
            Backup
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => importInputRef.current?.click()}
            title="Restore applications from a HireTrack backup file (merges, skips duplicates)"
          >
            <IconUpload size={18} />
            Restore
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importBackup(file);
              e.target.value = "";
            }}
          />
          <button type="button" className="btn btn-amber" onClick={openAdd}>
            <IconPlus size={18} />
            Add application
          </button>
        </div>
      </header>

      {backupNotice && (
        <p className="backup-notice" role="status">
          {backupNotice}
          <button
            type="button"
            className="backup-notice-close"
            onClick={() => setBackupNotice("")}
            aria-label="Dismiss"
          >
            <IconX size={14} />
          </button>
        </p>
      )}

      {/* ---------- stats ---------- */}
      <section className="stats" aria-label="Application statistics">
        <div className="stat">
          <div className="stat-top">
            <span className="stat-label">Total</span>
            <span className="stat-icon indigo">
              <IconBriefcase size={18} />
            </span>
          </div>
          <span className="stat-value">{stats.total}</span>
          <span className="stat-sub">applications tracked</span>
        </div>
        <div className="stat">
          <div className="stat-top">
            <span className="stat-label">Interviews</span>
            <span className="stat-icon amber">
              <IconCalendar size={18} />
            </span>
          </div>
          <span className="stat-value">{stats.interviews}</span>
          <span className="stat-sub">in the interview stage</span>
        </div>
        <div className="stat">
          <div className="stat-top">
            <span className="stat-label">Offers</span>
            <span className="stat-icon green">
              <IconTrophy size={18} />
            </span>
          </div>
          <span className="stat-value">{stats.offers}</span>
          <span className="stat-sub">offers received</span>
        </div>
        <div className="stat">
          <div className="stat-top">
            <span className="stat-label">Rejected</span>
            <span className="stat-icon rose">
              <IconXCircle size={18} />
            </span>
          </div>
          <span className="stat-value">{stats.rejected}</span>
          <span className="stat-sub">closed without an offer</span>
        </div>
        <div className="stat">
          <div className="stat-top">
            <span className="stat-label">Response rate</span>
            <span className="stat-icon violet">
              <IconTrending size={18} />
            </span>
          </div>
          <span className="stat-value">{stats.responseRate}%</span>
          <span className="stat-sub">of applied roles got a reply</span>
        </div>
      </section>

      {/* ---------- weekly application goal (Day 13) ---------- */}
      <section className="weekly-goal" aria-label="Weekly application goal">
        <div className="weekly-goal-head">
          <div>
            <h2>Weekly goal</h2>
            <p>
              {appliedThisWeek >= weeklyGoal
                ? `Goal reached — ${appliedThisWeek} application${appliedThisWeek === 1 ? "" : "s"} in the last 7 days.`
                : `${appliedThisWeek} of ${weeklyGoal} applications in the last 7 days — ${weeklyGoal - appliedThisWeek} to go.`}
            </p>
          </div>
          <div className="weekly-goal-controls" aria-label="Set weekly goal">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => changeWeeklyGoal(weeklyGoal - 1)}
              disabled={weeklyGoal <= 1}
              aria-label="Lower weekly goal"
            >
              −
            </button>
            <span className="weekly-goal-value">{weeklyGoal}/week</span>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => changeWeeklyGoal(weeklyGoal + 1)}
              disabled={weeklyGoal >= 30}
              aria-label="Raise weekly goal"
            >
              +
            </button>
          </div>
        </div>
        <div
          className="weekly-goal-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={weeklyGoal}
          aria-valuenow={Math.min(appliedThisWeek, weeklyGoal)}
          aria-label={`${appliedThisWeek} of ${weeklyGoal} applications this week`}
        >
          <span
            className="weekly-goal-fill"
            style={{
              width: `${Math.min(100, (appliedThisWeek / weeklyGoal) * 100)}%`,
            }}
          />
        </div>
      </section>

      {/* ---------- application activity (Day 14) ---------- */}
      <section className="activity" aria-label="Application activity">
        <div className="weekly-goal-head">
          <div>
            <h2>Application activity</h2>
            <p>
              {activity.total === 0
                ? "No applications in the last 14 days yet — today is a good day to start the streak."
                : `${activity.total} application${activity.total === 1 ? "" : "s"} in the last 14 days${activity.streak > 0 ? ` — ${activity.streak}-day streak` : ""}.`}
            </p>
          </div>
        </div>
        <div className="activity-days">
          {activity.days.map((d) => (
            <div
              key={d.date}
              className={`activity-day${d.count > 0 ? " activity-day-active" : ""}`}
              title={`${d.date}: ${d.count} application${d.count === 1 ? "" : "s"}`}
            >
              <span className="activity-count">{d.count > 0 ? d.count : ""}</span>
              <span className="activity-dot" aria-hidden="true" />
              <span className="activity-label">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- waiting longest (Day 15) ---------- */}
      <section className="waiting" aria-label="Waiting longest">
        <div className="weekly-goal-head">
          <div>
            <h2>Waiting longest</h2>
            <p>
              {waitingLongest.length === 0
                ? "Nothing has been waiting 5+ days in Applied or Screening. All caught up."
                : "Applied 5+ days ago and still waiting — a short follow-up can restart the conversation."}
            </p>
          </div>
        </div>
        {waitingLongest.length > 0 && (
          <ul className="waiting-list">
            {waitingLongest.map(({ app, waiting }) => (
              <li key={app.id} className="waiting-item">
                <span className="waiting-main">
                  <strong>{app.company}</strong> — {app.role}
                  <span className="waiting-sub">
                    {app.status} · applied {fmtDate(app.dateApplied)}
                  </span>
                </span>
                <span className="waiting-days">{waiting} days</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => markFollowedUp(app)}
                  aria-label={`Mark ${app.company} followed up, next follow-up in 7 days`}
                >
                  Followed up
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------- pipeline conversion (Day 16) ---------- */}
      <section className="pipeline" aria-label="Pipeline conversion">
        <div className="weekly-goal-head">
          <div>
            <h2>Pipeline conversion</h2>
            <p>
              {pipeline[0].count === 0
                ? "Add a real application and your conversion rates will appear here."
                : "How far your real applications get, stage by stage."}
            </p>
          </div>
        </div>
        {pipeline[0].count > 0 && (
          <ul className="pipeline-list">
            {pipeline.map((stage) => (
              <li key={stage.label} className="pipeline-row">
                <span className="pipeline-label">{stage.label}</span>
                <span
                  className="pipeline-track"
                  role="img"
                  aria-label={`${stage.label}: ${stage.count} of ${pipeline[0].count}, ${stage.rate} percent`}
                >
                  <span
                    className="pipeline-fill"
                    style={{ width: `${stage.rate}%` }}
                  />
                </span>
                <span className="pipeline-value">
                  {stage.count} · {stage.rate}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------- status charts (Day 2) ---------- */}
      <StatusCharts data={chartData} total={apps.length} />

      {/* ---------- salary insights (Day 6) ---------- */}
      <section className="salary" aria-label="Salary insights">
        <div className="charts-head">
          <h2>Salary insights</h2>
          <p>
            {salaryStats.count === 0
              ? "Add a salary to your applications and the numbers will appear here."
              : `Based on ${salaryStats.count} of ${salaryStats.total} application${salaryStats.total === 1 ? "" : "s"}${
                  salaryStats.without > 0
                    ? ` — ${salaryStats.without} ${salaryStats.without === 1 ? "doesn't" : "don't"} list a salary`
                    : ""
                }`}
          </p>
        </div>
        {salaryStats.count > 0 ? (
          <>
            <div className="salary-grid">
              <div className="salary-stat">
                <span className="salary-label">Average</span>
                <span className="salary-value">
                  {fmtMoney(salaryStats.average, salaryStats.currency)}
                </span>
                <span className="salary-sub">midpoint of each listed range</span>
              </div>
              <div className="salary-stat">
                <span className="salary-label">Lowest</span>
                <span className="salary-value">
                  {fmtMoney(salaryStats.min, salaryStats.currency)}
                </span>
                <span className="salary-sub">lowest end of any listed range</span>
              </div>
              <div className="salary-stat">
                <span className="salary-label">Highest</span>
                <span className="salary-value">
                  {fmtMoney(salaryStats.max, salaryStats.currency)}
                </span>
                <span className="salary-sub">highest end of any listed range</span>
              </div>
            </div>
            <div className="salary-range">
              <div
                className="salary-track"
                role="img"
                aria-label={`Salary range from ${fmtMoney(salaryStats.min, salaryStats.currency)} to ${fmtMoney(salaryStats.max, salaryStats.currency)}, average ${fmtMoney(salaryStats.average, salaryStats.currency)}`}
              >
                <span
                  className="salary-marker"
                  style={{
                    left: `${
                      salaryStats.max > salaryStats.min
                        ? ((salaryStats.average - salaryStats.min) /
                            (salaryStats.max - salaryStats.min)) *
                          100
                        : 50
                    }%`,
                  }}
                />
              </div>
              <div className="salary-range-labels">
                <span>{fmtMoney(salaryStats.min, salaryStats.currency)}</span>
                <span className="salary-range-avg">
                  avg {fmtMoney(salaryStats.average, salaryStats.currency)}
                </span>
                <span>{fmtMoney(salaryStats.max, salaryStats.currency)}</span>
              </div>
            </div>
            {salaryStats.mixedCurrency && (
              <p className="salary-note">
                Your listed salaries use different currencies, so figures are
                shown without a currency symbol.
              </p>
            )}
          </>
        ) : (
          <p className="salary-empty">
            Tip: write salaries like “$70,000 – $90,000”, “PKR 150,000” or
            “70k” — ranges, single figures and “k” shorthand all work.
          </p>
        )}
      </section>

      {/* ---------- deadline reminders (Day 7) ---------- */}
      <section className="due-week" aria-label="Follow-ups due this week">
        <div className="charts-head">
          <h2>Due this week</h2>
          <p>
            {dueThisWeek.length === 0
              ? "No follow-ups scheduled in the next 7 days."
              : `${dueThisWeek.length} follow-up${dueThisWeek.length === 1 ? "" : "s"} due in the next 7 days.`}
          </p>
        </div>
        {dueThisWeek.length > 0 ? (
          <ul className="due-list">
            {dueThisWeek.map((a) => {
              const diff = daysBetween(today, a.followUpDate);
              const when =
                diff === 0
                  ? "Today"
                  : diff === 1
                    ? "Tomorrow"
                    : `In ${diff} days`;
              return (
                <li key={a.id} className="due-row">
                  <span className={`badge ${STATUS_CLASS[a.status]}`}>
                    <span className="dot" />
                    {a.status}
                  </span>
                  <span className="due-who">
                    <span className="due-role">{a.role}</span>
                    <span className="due-company">{a.company}</span>
                  </span>
                  <span className={`due-when ${diff <= 1 ? "soon" : ""}`}>
                    {when} · {fmtDate(a.followUpDate)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="salary-empty">
            Tip: set a next follow-up date when you add or edit an
            application, and it will show up here as the date approaches.
          </p>
        )}
      </section>

      {followUpNotice && (
        <div className="backup-notice" role="status">
          <IconCheck size={16} />
          <span>{followUpNotice}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setFollowUpNotice("")}
            aria-label="Dismiss"
          >
            <IconX size={16} />
          </button>
        </div>
      )}

      {/* ---------- overdue alert ---------- */}
      {overdue.length > 0 && (
        <div className="alert" role="alert">
          <IconAlert size={18} />
          <span>
            {overdue.length} follow-up{overdue.length === 1 ? "" : "s"} overdue:{" "}
            {overdue.map((a) => a.company).join(", ")}
          </span>
        </div>
      )}

      {/* ---------- filters ---------- */}
      <section className="filters" aria-label="Filter applications">
        <div className="filters-row">
          <label className="search">
            <IconSearch size={18} />
            <input
              type="text"
              placeholder="Search by company or role…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") rememberSearch(search);
              }}
              onBlur={() => rememberSearch(search)}
              aria-label="Search by company or role"
            />
          </label>
          <select
            className="select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as JobType | "All")}
            aria-label="Filter by job type"
          >
            <option value="All">All job types</option>
            {JOB_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort applications"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="company">Company A–Z</option>
            <option value="followup">Follow-up date</option>
          </select>
        </div>
        {searchHistory.length > 0 && (
          <div className="search-history" aria-label="Recent searches">
            <span className="search-history-label">Recent:</span>
            {searchHistory.map((term) => (
              <button
                key={term.toLowerCase()}
                type="button"
                className={`history-chip ${
                  search.trim().toLowerCase() === term.toLowerCase()
                    ? "active"
                    : ""
                }`}
                onClick={() => {
                  setSearch(term);
                  rememberSearch(term);
                }}
              >
                {term}
              </button>
            ))}
            <button
              type="button"
              className="history-clear"
              onClick={clearSearchHistory}
            >
              Clear
            </button>
          </div>
        )}
        <div className="chips" role="group" aria-label="Filter by status">
          <button
            type="button"
            className={`chip ${statusFilter === "All" ? "active" : ""}`}
            onClick={() => setStatusFilter("All")}
          >
            All <span className="count">{apps.length}</span>
          </button>
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${statusFilter === s ? "active" : ""}`}
              onClick={() => setStatusFilter(s)}
            >
              {s} <span className="count">{statusCounts.get(s) ?? 0}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ---------- list ---------- */}
      <section className="list" aria-label="Applications">
        {filtered.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">
              <IconInbox size={30} />
            </div>
            <h3>
              {apps.length === 0
                ? "No applications yet"
                : "No applications match your filters"}
            </h3>
            <p>
              {apps.length === 0
                ? "Add your first application to start tracking your job search."
                : "Try a different search term or status filter."}
            </p>
            {apps.length === 0 && (
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <IconPlus size={18} />
                Add your first application
              </button>
            )}
          </div>
        ) : (
          filtered.map((app) => {
            const fu = followUpText(app);
            const confirming = confirmDeleteId === app.id;
            return (
              <article className="app-card" key={app.id}>
                <div className="app-head">
                  <div className="app-title">
                    <h3>{app.role}</h3>
                    <p>{app.company}</p>
                  </div>
                  <div className="app-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => openEdit(app)}
                      aria-label={`Edit ${app.role} at ${app.company}`}
                    >
                      <IconPencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => setConfirmDeleteId(app.id)}
                      aria-label={`Delete ${app.role} at ${app.company}`}
                    >
                      <IconTrash size={16} />
                    </button>
                  </div>
                </div>

                <div className="badges">
                  <span className={`badge ${STATUS_CLASS[app.status]}`}>
                    <span className="dot" />
                    {app.status}
                  </span>
                  <span className="badge badge-type">{app.jobType}</span>
                  {app.isSample && <span className="badge badge-sample">Sample</span>}
                </div>

                <div className="meta">
                  {app.location && (
                    <span className="meta-row">
                      <IconPin size={16} />
                      {app.location}
                    </span>
                  )}
                  {app.salary && (
                    <span className="meta-row">
                      <IconBanknote size={16} />
                      {app.salary}
                    </span>
                  )}
                  <span className="meta-row">
                    <IconCalendar size={16} />
                    Applied {fmtDate(app.dateApplied)}
                  </span>
                  {app.jobLink && (
                    <span className="meta-row">
                      <IconLink size={16} />
                      <a href={app.jobLink} target="_blank" rel="noreferrer">
                        View job posting
                      </a>
                    </span>
                  )}
                </div>

                <div className={fu.cls}>
                  <IconClock size={16} />
                  {fu.text}
                </div>

                {/* ---------- quick follow-up actions (Day 12) ---------- */}
                {app.followUpDate &&
                  app.status !== "Offer" &&
                  app.status !== "Rejected" && (
                    <div className="followup-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => markFollowedUp(app)}
                      >
                        <IconCheck size={16} />
                        Followed up — next in 7 days
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => snoozeFollowUp(app)}
                      >
                        <IconClock size={16} />
                        Snooze 3 days
                      </button>
                    </div>
                  )}

                {app.notes && <p className="notes">{app.notes}</p>}

                {/* ---------- interview prep checklist (Day 5) ---------- */}
                {(() => {
                  const prep = normalizePrep(app.prep);
                  const doneCount = PREP_ITEMS.filter(
                    (item) => prep[item.key],
                  ).length;
                  const expanded = expandedPrepId === app.id;
                  return (
                    <div className="prep">
                      <button
                        type="button"
                        className="prep-head"
                        onClick={() =>
                          setExpandedPrepId(expanded ? null : app.id)
                        }
                        aria-expanded={expanded}
                        aria-label={`Interview prep for ${app.role} at ${app.company}, ${doneCount} of 3 done`}
                      >
                        <span className="prep-title">Interview prep</span>
                        <span className="prep-progress">
                          {doneCount} of 3 done
                        </span>
                        <span className={`prep-chevron ${expanded ? "open" : ""}`}>
                          <IconChevron size={16} />
                        </span>
                      </button>
                      {expanded && (
                        <ul className="prep-list">
                          {PREP_ITEMS.map((item) => (
                            <li key={item.key}>
                              <label
                                className={`prep-item ${prep[item.key] ? "done" : ""}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={prep[item.key]}
                                  onChange={() => togglePrep(app.id, item.key)}
                                />
                                <span>{item.label}</span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}

                {confirming && (
                  <div className="confirm-delete">
                    <span>Delete this application?</span>
                    <span className="spacer" />
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => deleteApplication(app.id)}
                    >
                      <IconTrash size={16} />
                      Delete
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <footer className="footer">
        {isSupabaseConfigured
          ? "HireTrack saves to your browser first. Sign in with GitHub and applications sync to your own Supabase project, visible only to your account."
          : "HireTrack stores everything in your browser (localStorage). No account, no server — your data never leaves this device."}
      </footer>

      {/* ---------- add / edit modal ---------- */}
      {modalOpen && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "Edit application" : "Add application"}
          >
            <div className="modal-head">
              <h2>{editingId ? "Edit application" : "Add application"}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={closeModal}
                aria-label="Close"
              >
                <IconX size={18} />
              </button>
            </div>
            <p className="modal-sub">
              {editingId
                ? "Update the details for this application."
                : "Track a new role from first application to offer."}
            </p>

            {formError && <div className="form-error">{formError}</div>}

            <div className="form-grid">
              <div className="field">
                <label htmlFor="f-company">
                  Company <span className="req">*</span>
                </label>
                <input
                  id="f-company"
                  type="text"
                  placeholder="e.g. Northwind Labs"
                  value={draft.company}
                  onChange={(e) => {
                    /* Day 8 — editing company/role clears a stale duplicate
                       warning; the check runs again on the next save. */
                    setDuplicate(null);
                    setDraft({ ...draft, company: e.target.value });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="f-role">
                  Role <span className="req">*</span>
                </label>
                <input
                  id="f-role"
                  type="text"
                  placeholder="e.g. Frontend Developer"
                  value={draft.role}
                  onChange={(e) => {
                    /* Day 8 — editing company/role clears a stale duplicate
                       warning; the check runs again on the next save. */
                    setDuplicate(null);
                    setDraft({ ...draft, role: e.target.value });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="f-location">Location</label>
                <input
                  id="f-location"
                  type="text"
                  placeholder="e.g. Remote — Worldwide"
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="f-type">Job type</label>
                <select
                  id="f-type"
                  value={draft.jobType}
                  onChange={(e) =>
                    setDraft({ ...draft, jobType: e.target.value as JobType })
                  }
                >
                  {JOB_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-salary">Salary</label>
                <input
                  id="f-salary"
                  type="text"
                  placeholder="e.g. $70,000 – $90,000"
                  value={draft.salary}
                  onChange={(e) => setDraft({ ...draft, salary: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="f-status">Status</label>
                <select
                  id="f-status"
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as Status })
                  }
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-applied">Date applied</label>
                <input
                  id="f-applied"
                  type="date"
                  value={draft.dateApplied}
                  onChange={(e) => setDraft({ ...draft, dateApplied: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="f-followup">Next follow-up date</label>
                <input
                  id="f-followup"
                  type="date"
                  value={draft.followUpDate}
                  onChange={(e) => setDraft({ ...draft, followUpDate: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="f-link">Job posting link</label>
                <input
                  id="f-link"
                  type="url"
                  placeholder="https://…"
                  value={draft.jobLink}
                  onChange={(e) => setDraft({ ...draft, jobLink: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="f-notes">Notes</label>
                <textarea
                  id="f-notes"
                  placeholder="Recruiter name, interview prep, what stood out…"
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </div>
            </div>

            {/* ---------- duplicate warning (Day 8) ---------- */}
            {duplicate && (
              <div className="dup-warning" role="alert">
                <div className="dup-head">
                  <IconAlert size={18} />
                  This role is already in your tracker
                </div>
                <p className="dup-body">
                  You already have <strong>{duplicate.role}</strong> at{" "}
                  <strong>{duplicate.company}</strong> —{" "}
                  <span className={`badge ${STATUS_CLASS[duplicate.status]}`}>
                    <span className="dot" />
                    {duplicate.status}
                  </span>{" "}
                  · applied {fmtDate(duplicate.dateApplied)}.
                </p>
                <p className="dup-body">
                  It may be a re-application or a second posting for the same
                  role. Add it anyway, or keep editing to change the company
                  or role.
                </p>
                <div className="dup-actions">
                  <button
                    type="button"
                    className="btn btn-amber"
                    onClick={() => performSave(cleanDraft())}
                  >
                    <IconCheck size={16} />
                    {editingId ? "Save anyway" : "Add anyway"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setDuplicate(null)}
                  >
                    Keep editing
                  </button>
                </div>
              </div>
            )}

            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={saveApplication}
              >
                <IconCheck size={16} />
                {editingId ? "Save changes" : "Add application"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
