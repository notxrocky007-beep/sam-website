// VYRO — Lyra image (Nano Banana / Gemini image model) Edge Function
//
// Kaam: Lyra chat se photo banana / photo edit karna. GEMINI_API_KEY sirf
// Supabase secret me rehti hai — app/website/GitHub code me kabhi nahi jati.
//
// Deploy (ek baar):
//   supabase functions deploy lyra-image --no-verify-jwt
//   (GEMINI_API_KEY secret pehle se set hai lyra-ai ke liye; wahi use hoga.
//    Model badalna ho to: supabase secrets set GEMINI_IMAGE_MODEL=gemini-2.5-flash-image)
//
// Request:  POST { "prompt": "ek sunset beach photo banao",
//                  "image": "<base64, optional — edit ke liye>",
//                  "mimeType": "image/jpeg" }
//           Headers: apikey + Authorization: Bearer <Supabase user token>
// Response: { "image": "<base64>", "mimeType": "image/png", "text": "..." }
// Error:    { "error": "..." }  (429 = free limit khatam, sach me dikhao)

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

// Halka per-instance rate limit (asal limit Gemini free tier ki hai)
const hits = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > 6; // 6 photo / minute / user
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return json({ error: "Image service is not set up yet (GEMINI_API_KEY secret missing)." }, 503);
  }
  const model = Deno.env.get("GEMINI_IMAGE_MODEL") ?? "gemini-2.5-flash-image";

  let body: { prompt?: string; image?: string; mimeType?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const prompt = (body.prompt ?? "").trim();
  if (!prompt || prompt.length > 1000) {
    return json({ error: "Write what photo to make (max 1000 characters)." }, 400);
  }
  if (body.image && body.image.length > 8_000_000) {
    return json({ error: "Photo is too large to edit. Choose a smaller photo." }, 413);
  }

  const auth = req.headers.get("authorization") ?? "";
  const rateKey = auth.slice(-24) || req.headers.get("x-forwarded-for") || "anon";
  if (rateLimited(rateKey)) {
    return json({ error: "Too many photos in a minute. Wait a little and try again." }, 429);
  }

  const parts: unknown[] = [{ text: prompt }];
  if (body.image) {
    parts.push({
      inline_data: {
        mime_type: body.mimeType ?? "image/jpeg",
        data: body.image,
      },
    });
  }

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      },
    );
  } catch {
    return json({ error: "Image service could not be reached. Try again." }, 502);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.error?.message ?? `Image service HTTP ${res.status}`;
    if (res.status === 429) {
      return json({
        error: "Free photo limit is over for now. Try again after some time.",
        detail: msg,
      }, 429);
    }
    return json({ error: msg }, res.status >= 500 ? 502 : res.status);
  }

  const outParts = data?.candidates?.[0]?.content?.parts ?? [];
  let image = "";
  let mimeType = "image/png";
  let text = "";
  for (const part of outParts) {
    const inline = part.inlineData ?? part.inline_data;
    if (inline?.data) {
      image = inline.data;
      mimeType = inline.mimeType ?? inline.mime_type ?? mimeType;
    }
    if (part.text) text += part.text;
  }
  if (!image) {
    return json({
      error: text || "Photo could not be made for this prompt. Try describing it differently.",
    }, 422);
  }
  return json({ image, mimeType, text });
});
