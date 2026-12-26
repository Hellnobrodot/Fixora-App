const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.error("Supabase smoke test failed: Expo URL or publishable key is missing.");
  process.exit(1);
}

for (const [table, column] of [
  ["products", "id"],
  ["profiles", "id"],
  ["follows", "follower_id"],
  ["posts_feed", "id,media_urls,author_id"],
]) {
  const endpoint = new URL(`/rest/v1/${table}?select=${column}&limit=1`, url);
  const response = await fetch(endpoint, {
    headers: { apikey: key, Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !Array.isArray(await response.json())) {
    throw new Error(`Supabase smoke test failed for ${table} (HTTP ${response.status}).`);
  }
  console.log(`Supabase read passed for ${table}.`);
}
