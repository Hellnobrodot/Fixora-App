import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const url =
  "https://epnlgpakpkydkcfhjohl.supabase.co/functions/v1/fixora-updates";
const runtime = "fixora-android-6";
const headers = {
  "expo-platform": "android",
  "expo-runtime-version": runtime,
  apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
};
// Mirror Expo Android FileDownloader.createRequestForAsset, which omits runtime.
const assetHeaders = {
  "expo-platform": "android",
  "expo-protocol-version": "1",
  "expo-api-version": "1",
  "expo-updates-environment": "BARE",
  apikey: headers.apikey,
};
const response = await fetch(url, { headers });
assert.equal(response.status, 200);
assert.equal(response.headers.get("expo-protocol-version"), "1");
const manifest = await response.json();
assert.equal(manifest.runtimeVersion, runtime);
assert.equal(
  manifest.extra.expoClient.android.package,
  "com.fixora.standalone",
);
for (const override of [
  { "expo-current-update-id": manifest.id },
  { "expo-runtime-version": "incompatible" },
  { "expo-platform": "ios" },
]) {
  const check = await fetch(url, { headers: { ...headers, ...override } });
  assert.equal(check.status, 204);
}
const queue = [manifest.launchAsset, ...manifest.assets];
const count = queue.length;
let bytes = 0;
async function verify() {
  while (queue.length) {
    const item = queue.shift();
    const launch = item === manifest.launchAsset && manifest.metadata?.compressedLaunch;
    assert.equal(
      item.url,
      launch ? url + "?bundle=" + item.key :
      "https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/android-ota/assets/" +
        item.key,
    );
    const res = await fetch(item.url, { headers: launch ? assetHeaders : {}, signal: AbortSignal.timeout(45000) });
    assert.equal(res.status, 200, item.key);
    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(
      createHash("sha256").update(body).digest("base64url"),
      item.hash,
    );
    bytes += body.length;
  }
}
await Promise.all(Array.from({ length: 5 }, verify));
console.log(
  "Verified",
  manifest.id,
  count,
  "files",
  bytes,
  "bytes including cached assets.",
);
