// All requests except health checks require either a current Supabase access token
// or a Paystack HMAC. Verify a successful charge directly before posting it.
import { createClient } from "npm:@supabase/supabase-js@2";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const secret = Deno.env.get("PAYSTACK_SECRET_KEY") || "";
const testing = secret.startsWith("sk_test_");
const enabled =
  testing ||
  (secret.startsWith("sk_live_") &&
    Deno.env.get("FIXORA_PAYSTACK_LIVE") === "enabled");
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
async function signature(body: string, hex: string) {
  if (!/^[a-f0-9]{128}$/i.test(hex)) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    Uint8Array.from(hex.match(/../g)!, (v) => parseInt(v, 16)),
    enc.encode(body),
  );
}
async function api(endpoint: string, body?: unknown) {
  const res = await fetch("https://api.paystack.co/transaction/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + secret,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  const json = await res.json();
  if (!res.ok || !json.status) throw Error("Payment provider unavailable");
  return json.data;
}
async function db(
  op: string,
  account: string | null,
  params: Record<string, unknown>,
) {
  const { data, error } = await admin.rpc("paystack_session", {
    op,
    account,
    testing,
    ...params,
  });
  if (error) throw Error("Checkout unavailable");
  return data;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({}, 405);
  const sig = req.headers.get("x-paystack-signature");
  try {
    const raw = await req.text();
    if (raw.length > 100000) return reply({}, 413);
    if (sig !== null && (!enabled || !(await signature(raw, sig))))
      return reply({}, 401);
    const input = JSON.parse(raw);
    if (sig === null && input.action === "config")
      return reply({ enabled, testing });
    if (!enabled)
      return reply(
        { enabled: false, error: "Paystack is not connected yet." },
        503,
      );
    let account: string | null = null;
    let ref = input.ref;
    if (sig !== null) {
      if (input.event !== "charge.success") return reply({ ok: true });
      ref = input.data?.reference;
      if (typeof ref !== "string" || !ref.startsWith("FX-"))
        return reply({ ok: true });
    } else {
      const token = req.headers
        .get("authorization")
        ?.match(/^Bearer (.+)$/i)?.[1];
      if (!token) return reply({}, 401);
      const {
        data: { user },
        error,
      } = await admin.auth.getUser(token);
      if (error || !user?.email)
        return reply({ error: "Sign in with a verified email." }, 401);
      account = user.id;
      if (input.action === "start") {
        if (!user.email_confirmed_at || input.coins != null ||
          typeof input.order !== "string" || !/^[a-f0-9-]{36}$/i.test(input.order))
          return reply({error:"Only physical orders are supported."}, 400);
        const physical = await admin.from("orders").select("id").eq("customer_id", account)
          .eq("status","pending").eq("id",input.order).maybeSingle();
        if (physical.error || !physical.data) return reply({}, 403);
        if (
          (input.order != null && typeof input.order !== "string") ||
          (input.coins != null && !Number.isSafeInteger(input.coins))
        )
          return reply({}, 400);
        const p = await db("start", account, {
          order_key: input.order || null,
          units: input.coins ?? null,
        });
        if (p.url || p.paid) return reply(p);
        const data = await api("initialize", {
          email: user.email,
          amount: p.amount,
          currency: "GHS",
          reference: p.ref,
          channels: ["card", "mobile_money"],
        });
        if (
          data.reference !== p.ref ||
          new URL(data.authorization_url).origin !==
            "https://checkout.paystack.com"
        )
          throw Error("Invalid checkout");
        return reply(
          await db("link", account, {
            reference_id: p.ref,
            hosted: data.authorization_url,
          }),
        );
      }
      if (input.action !== "verify") return reply({}, 400);
    }
    if (typeof ref !== "string" || !/^FX-[0-9a-f-]{36}$/.test(ref))
      return reply({}, 400);
    if (account) {
      const p = await db("status", account, { reference_id: ref });
      if (p.paid) return reply({ paid: true, test: testing });
    }
    const data = await api("verify/" + encodeURIComponent(ref));
    if (
      data.reference !== ref ||
      data.currency !== "GHS" ||
      data.domain !== (testing ? "test" : "live") ||
      !Number.isSafeInteger(data.amount)
    )
      return reply({}, 409);
    if (data.status !== "success")
      return reply({ paid: false }, sig ? 503 : 200);
    await db("settle", account, {
      reference_id: ref,
      amount_minor: data.amount,
    });
    return reply({ paid: true, test: testing });
  } catch {
    return reply(
      { error: "Could not verify checkout. Check the order or try again." },
      sig ? 503 : 400,
    );
  }
});
