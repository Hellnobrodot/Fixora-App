// Optional short-lived TURN REST credentials for authenticated call participants.
// The shared TURN secret belongs only in Supabase function secrets and coturn.
import { createClient } from "npm:@supabase/supabase-js@2";
Deno.serve(async (request) => {
  const headers = { "Cache-Control": "no-store" };
  const reply = (iceServers: unknown[] = []) =>
    Response.json({ iceServers }, { headers });
  const urls = (Deno.env.get("FIXORA_TURN_URLS") || "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => /^turns?:\S+$/.test(v));
  const secret = Deno.env.get("FIXORA_TURN_SECRET");
  if (!secret || !urls.length) return reply();
  const authorization = request.headers.get("Authorization");
  if (!authorization) return new Response(null, { status: 401 });
  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  const { data } = await client
    .from("fixora_calls")
    .select("id")
    .eq("state", "accepted")
    .gte("created_at", new Date(Date.now() - 120000).toISOString())
    .limit(1)
    .maybeSingle();
  if (!data) return new Response(null, { status: 403 });
  const username = Math.floor(Date.now() / 1000 + 7200) + ":" + data.id;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(username),
  );
  return reply([
    {
      urls,
      username,
      credential: btoa(String.fromCharCode(...new Uint8Array(signature))),
    },
  ]);
});
