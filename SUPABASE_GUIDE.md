# Day 17 — Supabase Sync: tumhare end ke steps

Code saara tayyar hai. Tumhein sirf Supabase par project banana hai, ek SQL
file chalani hai, aur do values `.env.local` mein daalni hain. Ek ek step
karo, jaldi nahi. **Apni keys Muse ko ya kisi ko bhi bhejne ki zaroorat
nahi hai** — wo sirf tumhari `.env.local` file mein rahen gi.

## Pehle teen cheezein samajh lo (yehi seekhna hai)

- **Supabase** ek hosted Postgres database hai jiske saath tayyar API milti
  hai. Matlab apna server likhe baghair browser seedha database se baat
  kar sakta hai — `@supabase/supabase-js` wali library yehi kaam karti hai.
- **Anon key** tumhare project ki public chaabi hai. Ye browser mein jaati
  hai, is liye ye secret nahi hoti — asal hifazat database ke rules karte
  hain, chaabi chhupana nahi.
- **RLS (Row Level Security)** wo rules hain. RLS on ho to table ko koi
  chhoo nahi sakta jab tak ek "policy" ijazat na de. Day 18 mein policies
  ye kahen gi ke "har user sirf apni rows dekhe".

## ⚠️ Security ki saaf baat — pehle ye parho

Day 17 mein **login nahi hai** (wo Day 18 hai). Is liye aaj ki policies
kehti hain: "anon key saari rows parh aur likh sakti hai". Matlab jiske
paas bhi tumhara Project URL + anon key ho, wo ye table parh, badal ya
delete kar sakta hai.

- Ye **seekhne aur apni machine par chalane ke liye theek hai**.
- **Day 18 auth se pehle isay public deploy mat karna** (Vercel par env
  vars ke saath) agar is mein asal job data hai.
- **service_role key kabhi app mein mat daalna** — na code mein, na
  `.env.local` ki `NEXT_PUBLIC_` values mein. Wo chaabi saare security
  rules bypass kar deti hai. Sirf **anon public** key use karni hai.
- `.env.local` gitignored hai (`.gitignore` mein `.env*` hai), to keys
  GitHub par nahi jayen gi. Commit se pehle phir bhi `git status` mein
  dekh lena ke `.env.local` list mein nahi hai.

## Step 1 — Supabase project banao

1. [supabase.com](https://supabase.com) par jao aur sign in karo (GitHub
   se sign in sab se asaan hai).
2. **New project** dabao. Tumhara ek purana paused free project ho sakta
   hai — usay unpause karne ke bajaye **naya project banana zyada saaf
   hai**, purani tables/settings ka koi jhanjhat nahi hoga.
3. Naam: `hiretrack`. Database password jo bhi rakho, kahin note kar lo
   (aaj iski zaroorat nahi paregi, lekin bhoolna nahi). Region jo qareeb
   ho wo chun lo. **Create new project** — banne mein ek do minute lagte hain.

## Step 2 — Table banao (SQL chalao)

1. Project khul jaye to left sidebar mein **SQL Editor** par jao.
2. **New query** dabao.
3. Zip mein mili `supabase/schema.sql` file kholo, **poori file copy** karke
   editor mein paste kar do.
4. **Run** dabao (ya Ctrl+Enter).
5. "Success. No rows returned" aana chahiye. Ye file dobara chalana bhi
   safe hai — data delete nahi hota.

Is SQL ne kya kiya: `applications` table banayi (wohii fields jo app mein
hain, sirf naam snake_case mein, jaise `dateApplied` → `date_applied`),
RLS on kiya, aur Day 17 wali chaar anon policies lagayen. File ke andar
har hisse par comment hai — ek dafa parh zaroor lena.

## Step 3 — Do values lo

1. Left sidebar mein **Settings** (gear icon) → **API**.
2. Wahan se do cheezein chahiye:
   - **Project URL** — kuch is tarah ki: `https://xxxxxxxxxxxx.supabase.co`
   - **anon public** key — lambi si string, `eyJ...` se shuru hoti hai.
     (Naye dashboard mein ye **API Keys** ke neeche bhi mil sakti hai;
     `service_role` wali ko chhoona bhi nahi.)

## Step 4 — `.env.local` banao

Apne hiretrack folder ke andar (jahan `package.json` hai) ek nayi file
banao jiska naam bilkul ye ho: `.env.local`

Us mein sirf ye do lines, apni values ke saath (quotes nahi, spaces nahi):

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...tumhari-anon-key...
```

Zip mein `.env.example` bhi hai — usi ko copy karke naam badal lena sab se
asaan hai.

## Step 5 — Chalao aur test karo

hiretrack folder mein terminal khol kar:

```
npm install
npm run dev
```

`npm install` is liye ke `package.json` mein nayi library
(`@supabase/supabase-js`) aayi hai. Phir browser mein
`http://localhost:3000` kholo.

Test, is order mein:

1. Header mein **"Cloud sync on"** (hara dot) dikhna chahiye. "Cloud sync
   off" dikhe to matlab `.env.local` nahi mili — file ka naam aur jagah
   check karo, phir dev server band karke dobara chalao (env vars sirf
   start par parhi jaati hain).
2. Pehli dafa cloud khaali hota hai, to app tumhari mojooda list khud
   upload kar deti hai. Supabase dashboard mein **Table Editor** →
   `applications` kholo — rows nazar aani chahiye.
3. App mein ek nayi application add karo, do second ruko, Table Editor
   refresh karo — **nayi row wahan honi chahiye**. Yehi aaj ka asal test hai.
4. Ek application delete karke bhi dekho — row cloud se bhi gayab hogi.
5. "Sync error" aaye to ghabrana nahi: data localStorage mein safe hai,
   kuch khoya nahi. Aam wajahen: SQL nahi chalayi, URL/key mein ghalti,
   ya project abhi ban raha tha. Step 2 aur 4 dobara check karo.

## Code kahan hai, seekhne ke liye

- `lib/supabaseSync.ts` — saara Supabase kaam yahan hai, har hisse par
  comment ke saath: client banana, camelCase ↔ snake_case mappers,
  `fetchApplications()` (cloud se parhna), `pushApplications()` (upsert +
  delete). Ye file araam se parho, yehi Day 17 ka sabak hai.
- `app/page.tsx` mein sirf do chhote hisse jude hain: pehla cloud read
  (cloud mein data ho to cloud jeetta hai, khaali ho to local upload hota
  hai), aur har tabdeeli par 800ms debounce ke baad push.
- Env vars na hon to app **bilkul Day 16 jaisi** chalti hai — localStorage
  only, koi error nahi. Is liye GitHub/Vercel par bina env vars ke deploy
  ab bhi safe hai.

## Aage kya hai

Day 18 mein Supabase Auth (login) aayega aur policies badal jayen gi:
har row par `user_id`, aur rule ye ke sirf maalik apni rows dekhe. Tab hi
ye public deploy ke qabil hoga aur doosre device par bhi chalega.
