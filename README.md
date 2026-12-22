# Viloa — Create. Connect. Explore. Dominate.

> **Ye existing website ka updated Viloa version hai** — Sam (`@a8viiiiix`) ki bani hui
> website (pehle Sam Social Studio / `sam-a8viiiiix.lovable.app`) ko hi Viloa brand me
> update kiya gaya hai. Alag dusri website nahi hai: Sam ka profile, skills
> (Coding, Editing, Graphics Design, Gamer, App Design, AI Founder), `@a8viiiiix`,
> videos / story / chat / account — sab preserve hai, upar Viloa brand + naye features hain.

- **Brand:** Viloa · Tagline: *Create. Connect. Explore. Dominate.*
- **Logo:** Original SVG "V" monogram (kisi app ka logo nahi) + splash screen
- **Colors:** Deep Black + Dark Graphite + Electric Purple + Neon Blue, Dark/Light toggle (◐)
- **Owner:** Sam `@a8viiiiix` — Verified ✔ + Creator badge **sirf owner ko**
- **Contact:** notxrocky007@gmail.com
- **Instagram:** https://www.instagram.com/a8viiiiix?jplx=MWZidHNmbzM1NjBzcw==
- **Stack:** Single-page vanilla HTML/CSS/JS, GitHub Pages compatible, Supabase backend

## Files
| File | Kaam |
|---|---|
| `index.html` | Poori UI (Home/Explore/Create/Reels/Profile bottom nav) |
| `styles.css` | Viloa theme, dark/light, splash, skeleton, reels snap |
| `app.js` | Saari logic + Aliza support knowledge base |
| `config.js` | Supabase URL/anon key + AI endpoint placeholders |
| `supabase/schema.sql` | Poora backend schema + RLS + storage buckets |
| `.nojekyll` | GitHub Pages ke liye |

## Phase-wise status (sach, fake claim nahi)

### ✅ Phase 1 — Local preview me asal chal raha hai
Config khaali ho to **Local Preview Mode** banner dikhta hai; data sirf usi browser
(localStorage) me rehta hai — **permanent nahi hai**.
- Auth UI: username+password signup/login (unique username validation), email+password
- Home: For You / Following tabs, story circles + viewer + story like/reactions/reply/poll/question,
  photo/video/carousel posts, double-tap like, like/comment/reply/share/save/repost/pin/report,
  suggested creators + trending hashtags, pagination ("Aur load karo"), lazy images, skeleton (Explore)
- Reels: full-screen vertical snap, autoplay muted, like/comment/share/save/repost/follow, caption/hashtag
- Create: gallery se video upload (URL nahi) + title/caption + thumbnail option + progress,
  photo/carousel post, photo editor (crop/filter/rotate/text), video speed preview
- Explore/Search: exact username sabse upar, trending grid
- DM: 1-1 + group, gallery media, view once/twice, pic edit before send, reactions/reply/forward/delete/report,
  message requests accept/decline (bina follow kiye)
- Profile: DP + cover, bio, links, stats, Posts/Reels/Tagged/Saved/Pinned/Highlights tabs,
  public/private toggle, Share + har account ka alag QR (download bhi)
- Creator Dashboard: canvas chart (posts/followers/likes/comments/saves)
- Notifications center, Settings (logout, contact, theme), Owner admin panel (users, ban/unban, delete video/story, stats)
- **AI Creative Studio (Aliza):** support help topics (Account, Video upload, Follow, Message request,
  Story, Settings, Caption/Hashtag) step-by-step Hinglish guide + caption/hashtag generator +
  ideas/script local templates — ye **built-in knowledge base hai, fake AI claim nahi**

### 🟡 Phase 2 — Supabase setup ke baad chalega (permanent data)
- Google OAuth login, permanent accounts/posts/stories/chat/notifications (schema ready)
- Real video/story/DP/chat-media upload Supabase Storage par
- Communities/broadcast/notes/polls ka data, close friends, blocks, reports moderation
- Typing/online/read-receipts **live** (Supabase Realtime enable karne par)
- Video trim/text burn-in + auto-captions: backend processing (ffmpeg/Whisper) jodne par

### 🔴 Phase 3 — External dependency par ruka hai (UI entry + raasta ready, fake working nahi)
- **Voice/Video Calling:** LiveKit Cloud joda gaya hai (chat me 📞/🎥 button, incoming
  screen, mute/camera/end, call history). Account + token setup neeche step 6 me hai;
  setup na ho to button saaf setup message dega — fake call nahi
- **Live streaming:** Mux / Cloudflare Stream / LiveKit chahiye
- **Music Hub:** sirf **licensed ya public-domain** music; licensed library jodni hogi
- **Aliza asal AI:** AI backend endpoint + key (neeche steps)
- **Facebook Login:** Meta app + Supabase Facebook provider

## Setup — exact steps

### 1) GitHub Pages
1. Is folder ki saari files repo ke root (ya `docs/`) me push karo.
2. GitHub repo → **Settings → Pages** → Source: branch `main`, folder `/ (root)` → Save.
3. 1-2 minute me site live: `https://<username>.github.io/<repo>/`

### 2) Supabase (permanent data ke liye zaroori)
1. https://supabase.com par free project banao.
2. **SQL Editor** me `supabase/schema.sql` poora paste karke **Run** karo
   (tables, RLS, owner-badge rule aur storage buckets ban jayenge).
3. **Settings → API** se `Project URL` aur `anon public` key copy karke `config.js` me bharo:
   ```js
   SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
   SUPABASE_ANON_KEY: "eyJ...",
   ```
4. **Authentication → Providers → Email:** "Confirm email" **OFF** karo
   (username login synthetic email `username@users.sam-social.local` use karta hai).
5. **Authentication → URL Configuration:** Site URL = tumhari GitHub Pages URL,
   Redirect URLs me bhi wahi URL add karo.
6. Storage buckets schema se ban jate hain: `videos, stories, avatars, covers, chat-media, thumbnails`.
   Na bane hon to Dashboard → Storage me Public buckets haath se banao.
7. Realtime ke liye: **Database → Replication** me `messages` + `notifications` enable karo.
8. Rate limits: **Authentication → Rate Limits** me sensible limits set karo.

### 3) Google Login
1. Google Cloud Console me OAuth client banao (Web application).
2. Authorized redirect URI: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
3. Supabase → **Authentication → Providers → Google:** Client ID + Secret daal kar enable karo.

### 4) Facebook Login (optional, Phase 3)
1. developers.facebook.com par app banao, Facebook Login product add karo.
2. Valid OAuth Redirect URI: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
3. Supabase → Providers → Facebook me App ID + Secret daalo.

### 5) Aliza AI backend (asal AI ke liye)
Secret AI key **kabhi `config.js`/frontend me mat rakho**. Sahi raasta:
1. Supabase **Edge Function** banao, naam `aliza`:
   ```bash
   supabase functions new aliza
   supabase secrets set AI_API_KEY=sk-...   # apni AI provider key, sirf server par
   supabase functions deploy aliza
   ```
2. Function `POST {message, context}` le aur `{reply}` return kare
   (andar se apne AI provider ko call kare, Hinglish step-by-step system prompt ke saath).
3. `config.js` me bharo:
   ```js
   AI_ENDPOINT: "https://YOUR-PROJECT-REF.supabase.co/functions/v1/aliza",
   AI_API_KEY: "",  // sirf public/anon-safe key ho tabhi; secret key kabhi nahi
   ```
4. Endpoint na ho to Aliza built-in support guide se jawab deti hai aur UI me saaf likha aata hai.

### 6) Calling — LiveKit Cloud (code joda hua hai, sirf account/key baki)
Free **Build** plan: 5,000 participant-minutes/month, **hard cap** (limit khatam
to call rukegi, surprise bill nahi aayega). Research: `workspace/research/vyro-calling-2026-12-21.md`.
1. https://cloud.livekit.io par signup karo (GitHub/Google), free Build plan rakho, card mat lagao.
2. Project banao (naam `vyro`). Project URL note karo — `wss://vyro-xxxx.livekit.cloud` jaisa hoga.
3. **Settings → API keys → Create key:** API Key + API Secret copy karo (secret sirf ek baar dikhega).
4. Supabase Edge Function deploy karo (code repo me ready hai:
   `supabase/functions/livekit-token/index.ts` — logged-in user verify karke token deta hai):
   ```bash
   supabase functions deploy livekit-token
   supabase secrets set LIVEKIT_URL=wss://vyro-xxxx.livekit.cloud \
     LIVEKIT_API_KEY=APIxxxx LIVEKIT_API_SECRET=xxxx
   ```
   Secret **sirf** Edge Function me rahega, `config.js`/GitHub me kabhi mat daalna.
5. `config.js` me bharo (SUPABASE_URL + SUPABASE_ANON_KEY bhi bhare hon —
   incoming ringing Supabase Realtime se aati hai):
   ```js
   LIVEKIT_URL: "wss://vyro-xxxx.livekit.cloud",
   LIVEKIT_TOKEN_ENDPOINT: "https://YOUR-PROJECT-REF.supabase.co/functions/v1/livekit-token",
   ```
6. Test: do alag browser/account se login karke chat kholo, 📞/🎥 dabao —
   dusre ko incoming screen aani chahiye, Accept par asal call chalegi.
   Group chat me call karne se saare members ko ringing jayegi.
- **Live:** Mux/Cloudflare Stream → ingest + playback keys backend me; player page jodo.
  (LiveKit se bhi live ho sakta hai — wahi account kaam aayega.)
- **Music Hub:** Jamendo + Openverse + Internet Archive API se jude hain, sirf
  CC0/CC BY/CC BY-SA tracks dikhte hain (NC/ND filter). Setup:
  1. **Jamendo:** devportal.jamendo.com par free account + app banao, `client_id`
     `config.js` ke `JAMENDO_CLIENT_ID` me bharo. Free API sirf non-commercial
     use ke liye hai; Viloa monetize ho to licensing@jamendo.com se quote lo.
  2. **Openverse:** bina key chalega (20/min, 200/day). Zyada limit ke liye
     api.openverse.org par client register karke token `OPENVERSE_CLIENT_ID` me bharo.
  3. **Internet Archive:** koi key nahi, apne aap chalega.
  4. **Pixabay / Free Music Archive:** audio API nahi hai. Track download karke
     apne Supabase storage par host karo, phir `config.js` ke `PIXABAY_TRACKS` /
     `FMA_TRACKS` me title, artist, url, source_url, license ke saath add karo.
  - Har reel caption me artist credit rakho. Bina license gaana kabhi mat lagao.
  - Poori research: `workspace/research/vyro-music-2026-12-21.md`

## Admin (Owner)
- Owner gate: username `a8viiiiix` **ya** email `notxrocky007@gmail.com`.
- Settings → Owner Control Panel: users list, ban/unban, video/story delete, stats.
- Verified + Creator badge database trigger se bhi sirf owner ko milta hai.

## Testing
```bash
node --check app.js && node --check config.js   # syntax
python3 -m http.server 8000                      # local preview: http://localhost:8000
```
Check karo: signup → story lagao → video/photo post → double-tap like → comment/reply →
reels swipe → dusra account bana kar follow/message-request → QR → dashboard → theme toggle →
Aliza quick-help buttons. Supabase bharne ke baad banner gayab hona chahiye aur
dusre browser me login karke data dikhna chahiye (tabhi permanent confirm hoga).

## Limitations (saaf)
- Bina Supabase: data permanent nahi, dusre device par nahi dikhega, Google login nahi chalega.
- Bina AI endpoint: Aliza knowledge-base guide hai, generative AI nahi.
- Calling/Live/Music/Facebook login external setup ke bina nahi chalenge (UI me likha hai).
- Video trim/text export aur auto-captions backend processing mangte hain.

## Extra free tools (config.js placeholders)
- **PWA install:** `manifest.webmanifest` + `sw.js` + Viloa icons ready hain. HTTPS par
  site kholo → browser menu → "Install app / Add to Home screen". Phone me app jaisa chalega.
- **SEO / share:** Open Graph + Twitter meta tags index.html me lage hain.
- **Push notification (OneSignal free):** onesignal.com par Web app banao → App ID
  `config.js` ke `ONESIGNAL_APP_ID` me bharo. Khaali hai to band rahega.
- **Analytics:** plausible.io par site add karke domain `PLAUSIBLE_DOMAIN` me, ya
  Google Analytics 4 ka Measurement ID `GA_MEASUREMENT_ID` me bharo (ek hi chalega).
- **Error tracking (Sentry free):** sentry.io par Browser project banao → DSN
  `SENTRY_DSN` me bharo. Khaali hai to band rahega.
- **Image compression:** upload se pehle badi photo (300KB+) apne aap max 1600px
  JPEG me compress hoti hai — data aur storage bachta hai.
