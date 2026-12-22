// Viloa — configuration
// Permanent data ke liye apna Supabase project banao aur neeche dono values bharo.
// README.md me exact steps diye hain. Jab tak ye khaali hain, site LOCAL PREVIEW
// mode me chalegi (data sirf isi browser me rahega — permanent nahi hai).
window.SAM_CONFIG = {
  SUPABASE_URL: "https://bdravxywycokskmozebk.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_ZptNyeXBsnLhQ3BZaf0wTA_b7cTNyFN",   // publishable key
  AI_ENDPOINT: "https://bdravxywycokskmozebk.supabase.co/functions/v1/lyra-ai",         // Aliza AI backend endpoint, e.g. "https://YOUR-PROJECT.supabase.co/functions/v1/aliza" (POST {message} -> {reply})
  AI_API_KEY: "",          // SIRF public/anon-safe key ke liye. Asli secret AI key yahan MAT rakho — wo backend/Edge Function secret me rakho (README dekho).
  // ---- Music Hub (sirf licensed / CC music, copyright wala gaana nahi) ----
  JAMENDO_CLIENT_ID: "f6637e67",   // devportal.jamendo.com par free app bana kar client_id yahan bharo.
                           // Free API sirf non-commercial use ke liye hai; Viloa monetize ho to
                           // licensing@jamendo.com se commercial quote lena hoga.
  OPENVERSE_CLIENT_ID: "", // Optional. Bina key bhi chalega (20/min, 200/day limit).
                           // Zyada limit ke liye api.openverse.org par client register karo.
  // Pixabay Music ka audio API nahi hai. Track pixabay.com/music se download karke
  // apne Supabase storage par host karo, phir yahan add karo. Example:
  // { title:"Track naam", artist:"Artist", url:"https://.../track.mp3",
  //   source_url:"https://pixabay.com/music/...", license:"Pixabay Content License" }
  PIXABAY_TRACKS: [],
  // Free Music Archive ka API nahi hai aur deep-link mana hai. CC BY / CC0 track
  // download karke apne storage par host karo, credit ke saath yahan add karo. Example:
  // { title:"Track naam", artist:"Artist", url:"https://.../track.mp3",
  //   source_url:"https://freemusicarchive.org/...", license:"CC BY 4.0" }
  FMA_TRACKS: [],
  // ---- Calling (LiveKit Cloud, free Build plan: 5,000 participant-min/month, hard cap) ----
  // cloud.livekit.io par free project banao, wahan se project URL yahan bharo.
  LIVEKIT_URL: "wss://vyro-r96dw76l.livekit.cloud",
  // Token server = Supabase Edge Function (code: supabase/functions/livekit-token/).
  // LIVEKIT_API_KEY / LIVEKIT_API_SECRET sirf Edge Function ke secrets me rahenge,
  // is file (frontend/GitHub) me kabhi mat daalna.
  LIVEKIT_TOKEN_ENDPOINT: "https://bdravxywycokskmozebk.supabase.co/functions/v1/livekit-token",
  // ---- Extra free tools (key khaali = band, fake data nahi) ----
  ONESIGNAL_APP_ID: "",    // Push notification: onesignal.com free app bana kar App ID bharo
  PLAUSIBLE_DOMAIN: "",    // Analytics: plausible.io par site add karke domain bharo (ya GA_MEASUREMENT_ID)
  GA_MEASUREMENT_ID: "",   // Google Analytics 4 Measurement ID, e.g. "G-XXXXXXXXXX"
  SENTRY_DSN: "",          // Error tracking: sentry.io free project ka DSN bharo
  OWNER_EMAIL: "notxrocky007@gmail.com",
  OWNER_USERNAME: "a8viiiiix",
  INSTAGRAM_URL: "https://www.instagram.com/a8viiiiix?jplx=MWZidHNmbzM1NjBzcw=="
};
