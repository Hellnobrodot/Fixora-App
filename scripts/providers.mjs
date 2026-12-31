const env = process.env;
const url =
  "https://api.supabase.com/v1/projects/epnlgpakpkydkcfhjohl/config/auth";
async function request(patch) {
  const res = await fetch(url, {
    method: patch ? "PATCH" : "GET",
    headers: {
      Authorization: "Bearer " + env.SUPABASE_ACCESS_TOKEN,
      "Content-Type": "application/json",
    },
    body: patch ? JSON.stringify(patch) : undefined,
  });
  if (!res.ok)
    throw Error("Supabase configuration request failed " + res.status);
  return res.json();
}
const config = await request(),
  patch = {};
const redirects = new Set(
  (config.uri_allow_list || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
for (const scheme of ["fixora", "fixora-standalone"])
  for (const path of ["auth/callback", "reset-password"])
    redirects.add(scheme + "://" + path);
if ([...redirects].join(",") !== config.uri_allow_list)
  patch.uri_allow_list = [...redirects].join(",");
for (const provider of ["google", "apple"]) {
  const prefix = "external_" + provider + "_";
  if (config[prefix + "enabled"]) continue;
  const key = provider.toUpperCase();
  const id = env[key + "_CLIENT_ID"],
    secret = env[key + "_CLIENT_SECRET"];
  if (!id || !secret) {
    console.log(provider + " missing credentials");
    continue;
  }
  Object.assign(patch, {
    [prefix + "client_id"]: id,
    [prefix + "secret"]: secret,
    [prefix + "enabled"]: true,
  });
}
if (Object.keys(patch).length) await request(patch);
const final = await request();
for (const provider of ["google", "apple"])
  console.log(
    provider,
    final["external_" + provider + "_enabled"] ? "enabled" : "disabled",
  );
