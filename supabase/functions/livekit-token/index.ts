// VYRO — LiveKit token server (Supabase Edge Function)
//
// Kaam: logged-in Supabase user ko verify karke LiveKit room join karne ka
// short-lived JWT token deta hai. LIVEKIT_API_SECRET sirf yahan (server par)
// rehta hai — website/GitHub code me kabhi nahi jata.
//
// Deploy:
//   supabase functions deploy livekit-token
//   supabase secrets set LIVEKIT_URL=wss://vyro-xxxx.livekit.cloud \
//     LIVEKIT_API_KEY=APIxxxx LIVEKIT_API_SECRET=xxxx
// (SUPABASE_URL aur SUPABASE_ANON_KEY Edge Functions me pehle se milte hain.)
//
// Request:  POST { "room": "vyro-<conversationId>", "identity": "username", "name": "Naam" }
//           Headers: Authorization: Bearer <Supabase user access token>
// Response: { "token": "...", "url": "wss://..." }

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function b64url(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signLiveKitToken(
  apiKey: string,
  apiSecret: string,
  identity: string,
  name: string,
  room: string,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: apiKey,
    sub: identity,
    name,
    nbf: now,
    exp: now + 3600, // 1 ghanta
    video: {
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(sig))}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  try {
    const livekitUrl = Deno.env.get("LIVEKIT_URL") ?? "";
    const apiKey = Deno.env.get("LIVEKIT_API_KEY") ?? "";
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "";
    if (!livekitUrl || !apiKey || !apiSecret) {
      return json({ error: "LiveKit secrets set nahi hain (supabase secrets set karo)" }, 500);
    }

    // Sirf logged-in Supabase user ko token do
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json({ error: "Login zaroori hai" }, 401);
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: authHeader, apikey: anonKey },
    });
    if (!userRes.ok) return json({ error: "Session valid nahi hai, dobara login karo" }, 401);
    const user = await userRes.json();

    const body = await req.json().catch(() => ({}));
    const room = String(body.room ?? "");
    // Sirf VYRO ke apne room (vyro-<conversationId>) allow karo
    if (!/^vyro-[a-zA-Z0-9_-]{1,64}$/.test(room)) {
      return json({ error: "Galat room naam" }, 400);
    }
    // Identity hamesha asal user se lo, client jo bheje us par bharosa mat karo
    const identity = String(
      user.user_metadata?.username ?? body.identity ?? user.id,
    ).slice(0, 64);
    const name = String(user.user_metadata?.name ?? body.name ?? identity).slice(0, 64);

    const token = await signLiveKitToken(apiKey, apiSecret, identity, name, room);
    return json({ token, url: livekitUrl });
  } catch (e) {
    return json({ error: "Token ban nahi paya: " + (e as Error).message }, 500);
  }
});
