/* ------------------------------------------------------------------
   Day 17 — optional Supabase cloud sync.

   What this file does, in plain words:
   - Supabase is a hosted Postgres database with a ready-made API.
     Instead of writing our own server, the browser talks to that API
     with the @supabase/supabase-js client.
   - Sync is OPTIONAL. If the two environment variables below are not
     set, `supabase` stays null, every function here does nothing,
     and HireTrack works exactly as it did on Day 16: localStorage only.
   - When the variables ARE set, page.tsx loads applications from the
     cloud on start and pushes every later change back up.
     localStorage stays as the offline cache / fallback.

   Day 18 adds Supabase Auth (GitHub login). Sync now runs only for a
   signed-in user, and the database policies (supabase/schema.sql)
   let each user touch only rows whose user_id is their own id.
   NEVER put the service_role key in this app: it bypasses every
   security rule. Only the anon public key belongs here.
   ------------------------------------------------------------------ */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/* Next.js only exposes env vars that start with NEXT_PUBLIC_ to the
   browser. These come from .env.local (gitignored — never committed). */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* One client for the whole app, or null when sync is not configured.
   Creating the client does not make a network request by itself. */
export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

export const isSupabaseConfigured = supabase !== null;

/* The shape page.tsx works with (camelCase). It is repeated here so
   this file does not have to import from the page component.
   status / jobType stay plain strings here: page.tsx validates them
   against its own lists when cloud rows come back in. */
export interface SyncApplication {
  id: string;
  company: string;
  role: string;
  location: string;
  jobType: string;
  salary: string;
  status: string;
  dateApplied: string;
  followUpDate: string;
  jobLink: string;
  notes: string;
  createdAt: number;
  prep: { research: boolean; questions: boolean; thankYou: boolean };
  isSample?: boolean;
}

/* Postgres columns use snake_case by convention, TypeScript uses
   camelCase. These two small mappers are the only place that knows
   about both spellings — keep them in step with supabase/schema.sql. */
function toRow(app: SyncApplication, userId: string) {
  return {
    id: app.id,
    /* Day 18 — stamp every row with its owner. The RLS policies reject
       any row whose user_id is not the signed-in user's id. */
    user_id: userId,
    company: app.company,
    role: app.role,
    location: app.location,
    job_type: app.jobType,
    salary: app.salary,
    status: app.status,
    date_applied: app.dateApplied,
    follow_up_date: app.followUpDate,
    job_link: app.jobLink,
    notes: app.notes,
    created_at_ms: app.createdAt,
    prep: app.prep,
    is_sample: app.isSample === true,
  };
}

function fromRow(row: Record<string, unknown>): SyncApplication {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const prep = (row.prep ?? {}) as Partial<SyncApplication["prep"]>;
  return {
    id: str(row.id),
    company: str(row.company),
    role: str(row.role),
    location: str(row.location),
    jobType: str(row.job_type),
    salary: str(row.salary),
    status: str(row.status),
    dateApplied: str(row.date_applied),
    followUpDate: str(row.follow_up_date),
    jobLink: str(row.job_link),
    notes: str(row.notes),
    /* bigint can arrive as a string from Postgres; Number() covers both. */
    createdAt: Number(row.created_at_ms) || 0,
    prep: {
      research: prep.research === true,
      questions: prep.questions === true,
      thankYou: prep.thankYou === true,
    },
    isSample: row.is_sample === true,
  };
}

/* Read every application from the cloud.
   Returns null on any failure (not configured, offline, table missing)
   so the caller can keep the localStorage data instead of guessing.
   An empty array is a real answer: the table exists and has no rows. */
export async function fetchApplications(): Promise<SyncApplication[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("applications")
    .select("*")
    .order("created_at_ms", { ascending: true });
  if (error || !data) return null;
  return data.map((row) => fromRow(row as Record<string, unknown>));
}

/* Make the cloud table match the app's current list.
   1. upsert = "insert new rows, update rows whose id already exists",
      so one call covers both adding and editing.
   2. Deletes need a second step: read the ids that are in the cloud,
      then remove any that are no longer in the app.
   This "push the whole list" approach is simple and fine for one
   person with a small tracker. RLS scopes every read and delete to
   the signed-in user's own rows, so the stale-id sweep below can
   never see or remove anyone else's data.
   Returns true only when the cloud really matches. */
export async function pushApplications(
  apps: SyncApplication[],
  userId: string,
): Promise<boolean> {
  if (!supabase || !userId) return false;

  if (apps.length > 0) {
    const { error } = await supabase
      .from("applications")
      .upsert(
        apps.map((app) => toRow(app, userId)),
        { onConflict: "id" },
      );
    if (error) return false;
  }

  const { data, error } = await supabase.from("applications").select("id");
  if (error || !data) return false;

  const keep = new Set(apps.map((a) => a.id));
  const staleIds = data
    .map((row) => String((row as { id: unknown }).id))
    .filter((id) => !keep.has(id));

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("applications")
      .delete()
      .in("id", staleIds);
    if (deleteError) return false;
  }

  return true;
}

/* ------------------------------------------------------------------
   Day 18 — Supabase Auth helpers (GitHub login).

   How OAuth login works here, in plain words:
   1. signInWithGitHub() sends the browser to Supabase, which sends
      it on to GitHub to ask "allow this app?".
   2. GitHub sends the browser back to this app with a code in the
      URL; supabase-js exchanges it for a session and stores that
      session in localStorage, so a refresh keeps you signed in.
   3. Every database request then carries the user's access token,
      and Postgres knows auth.uid() — that is what the RLS policies
      compare user_id against. No password ever touches this app.
   Setup steps (GitHub OAuth app + Supabase provider) are in
   AUTH_GUIDE.md. The GitHub client secret goes only into the
   Supabase dashboard — never into this repo.
   ------------------------------------------------------------------ */

export interface AuthUser {
  id: string;
  /* GitHub username when available, else email, for the header label. */
  label: string;
}

function toAuthUser(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): AuthUser {
  const meta = user.user_metadata ?? {};
  const name =
    (typeof meta.user_name === "string" && meta.user_name) ||
    (typeof meta.preferred_username === "string" &&
      meta.preferred_username) ||
    user.email ||
    "Signed in";
  return { id: user.id, label: name };
}

/* Who is signed in right now (null when signed out / not configured).
   Reads the stored session; makes no network request of its own. */
export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ? toAuthUser(data.session.user) : null;
}

/* Call `listener` whenever sign-in state changes (login redirect
   landing, sign-out, token refresh). Returns an unsubscribe function. */
export function onAuthChange(
  listener: (user: AuthUser | null) => void,
): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    listener(session ? toAuthUser(session.user) : null);
  });
  return () => data.subscription.unsubscribe();
}

/* Start GitHub login. The browser leaves this page and comes back to
   the same address once GitHub approves. */
export async function signInWithGitHub(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: window.location.origin },
  });
  return !error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
