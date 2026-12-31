# Day 18 — GitHub login (Supabase Auth) guide

Roman Urdu mein, step by step. Ye sirf tumharay end ke steps hain —
code saara tayyar hai. **Koi secret (GitHub client secret, Supabase
keys, passwords) Muse ko mat bhejna, aur git mein commit mat karna.**

## Pehle samjho: login kaam kaisay karta hai

1. HireTrack mein "Sign in with GitHub" dabati ho.
2. Browser Supabase se hota hua GitHub par jata hai, GitHub poochta
   hai "allow karun?".
3. Allow karne par GitHub browser ko wapas HireTrack par bhej deta
   hai, aur Supabase session bana kar browser mein save kar deta hai.
   Refresh par bhi signed in rehti ho.
4. Us ke baad har database request ke saath tumhara login token jata
   hai. Database ko pata hota hai tum kaun ho (`auth.uid()`), aur
   nayi policies sirf wahi rows dikhati hain jin ka `user_id` tumhara
   hai. Koi aur login karay to usay sirf apni rows milengi.

Password HireTrack ko kabhi nahi milta — wo sirf GitHub ke paas hai.

## Step 1 — GitHub OAuth app banao (tumhara end)

1. GitHub par jao: **Settings → Developer settings → OAuth Apps →
   New OAuth App**.
2. **Application name:** `HireTrack`
3. **Homepage URL:** `http://localhost:3000`
4. **Authorization callback URL:** ye Supabase se milegi (Step 2
   mein wahan dikhti hai, kuch is tarah:
   `https://<tumhara-project>.supabase.co/auth/v1/callback`).
   Pehle Supabase wala page khol kar ye URL copy kar lo, phir yahan
   paste karo.
5. **Register application** dabao. Phir **Generate a new client
   secret** dabao. Client ID aur secret dono note kar lo — secret
   sirf ek dafa dikhta hai.

## Step 2 — Supabase mein GitHub provider on karo (tumhara end)

1. Supabase Dashboard → apna project → **Authentication → Providers
   → GitHub**.
2. Provider **enable** karo.
3. Wahan jo **Callback URL** dikh raha hai wo Step 1.4 mein GitHub
   app mein paste karna hai.
4. GitHub se mila **Client ID** aur **Client Secret** yahan paste
   karke **Save** karo. Secret sirf yahan jata hai — repo mein nahi,
   Muse ko nahi.
5. Phir **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs** mein add karo: `http://localhost:3000/**`

## Step 3 — Pehli dafa login karo (order zaroori hai)

1. HireTrack chalao: `npm run dev`, `http://localhost:3000` kholo.
   (`.env.local` mein Day 17 wali dono keys honi chahiye.)
2. Header mein **Sign in with GitHub** dabao, GitHub par allow karo.
3. Wapas HireTrack par aaogi, header mein tumhara GitHub naam aur
   "Sign out" dikhega. Sync abhi "Sync error" dikha sakta hai —
   ghabrana nahi, database policies abhi purani hain. Agla step wahi
   theek karta hai.

Ye pehla login Supabase mein tumhara user bana deta hai. SQL is ke
**baad** chalana hai, taake Day 17 wali purani rows (jin ka owner
nahi tha) tumharay account ko mil jayen.

## Step 4 — Day 18 SQL chalao (tumhara end)

1. Supabase Dashboard → **SQL Editor**.
2. `supabase/schema.sql` ki poori file paste karke **Run** dabao.
   - `user_id` column add hoga.
   - Purani bina-owner wali rows tumharay account ko mil jayengi
     (sirf tab, jab auth mein sirf ek hi user ho — yani tum).
   - Day 17 wali anon policies hat jayengi, per-user policies lag
     jayengi. Ab anon key akeli kuch nahi kar sakti.
3. HireTrack refresh karo. Header mein **Cloud sync on** aana
   chahiye.

Agar Day 17 ka SQL kabhi chalaya hi nahi tha, tab bhi yehi file
kaafi hai — table bhi yehi bana degi.

## Step 5 — Test karo

1. Ek test application add karo, Supabase **Table Editor →
   applications** mein dekho: row aayi ho aur `user_id` bhara ho.
2. **Sign out** karo: app local data par chalti rahegi, sync band.
3. Dobara sign in karo: cloud wali list wapas load hogi.
4. (Optional, sab se mazboot test) Kisi doosray browser/incognito
   mein sign in karke dekho — wahi applications dikhni chahiye.
   Yehi "across devices" wala faida hai.

## Public deploy kab kar sakti ho

Ab kar sakti ho — Day 17 wali warning khatam. Deploy par bas ye
yaad rakhna:

- Vercel par dono `NEXT_PUBLIC_` env vars add karna (anon key public
  hai, ye theek hai — security policies se aati hai, key chhupanay
  se nahi). **service_role key kabhi nahi.**
- Supabase **URL Configuration** mein apna Vercel domain Site URL /
  Redirect URLs mein add karna, warna login wapas localhost par
  bhejega.
- GitHub OAuth app ki Homepage URL bhi Vercel domain kar dena
  (callback URL wahi Supabase wali rahegi).

## Agar kahin atkay

- **Login ke baad wapas nahi aata / error page:** Redirect URLs
  (Step 2.5) aur GitHub callback URL (Step 1.4) dobara check karo —
  aksar yehi do jagah ghalti hoti hai.
- **Sync error login ke baad bhi:** Step 4 ka SQL chalaya tha?
  Table Editor mein `user_id` column hai?
- **Purani rows gayab lagti hain:** SQL login se pehle chala diya
  hoga, to claim wala step khaali gaya. Fikar nahi — rows database
  mein hain, sirf owner nahi mila. Screenshot bhej dena, ek chhoti
  si SQL se theek ho jayega. Data delete nahi hua.
