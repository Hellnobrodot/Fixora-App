import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
const { expo } = JSON.parse(readFileSync("app.json"));
if (
  expo.runtimeVersion !== "fixora-android-6" ||
  expo.android.package !== "com.fixora.standalone"
)
  throw Error("Use the test runtime only");
const dir = process.argv[2];
mkdirSync(dir + "/assets", { recursive: true });
const base =
  "https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/android-ota/assets/";
const { bundle, assets } = JSON.parse(readFileSync("dist/metadata.json"))
  .fileMetadata.android;
// Reject incomplete standalone exports before publishing a login-breaking update.
const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publicKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!projectUrl || projectUrl + "/functions/v1/fixora-updates" !== expo.updates.url ||
    !publicKey?.startsWith("sb_publishable_") || publicKey !== expo.updates.requestHeaders.apikey)
  throw Error("Missing or mismatched mobile project settings");
const binary = readFileSync("dist/" + bundle);
if (!binary.includes(projectUrl) || !binary.includes(publicKey))
  throw Error("Android bundle is missing mobile project settings");
for(const marker of ["brelap_register_actions","fixora_ring","commentReply","fxAnswer"]){
  if (!binary.includes(marker)) throw Error("Missing Android entry point: "+marker);
}
const mime = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  ttf: "font/ttf",
  otf: "font/otf",
  png: "image/png",
  gif: "image/gif",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  hbc: "application/javascript",
};
function add(path, ext) {
  const data = readFileSync("dist/" + path);
  const digest = createHash("sha256").update(data).digest();
  const key = ext === "hbc" ? digest.toString("hex") : path.split("/").pop();
  if (!/^[a-f0-9]{32,64}$/.test(key) || !/^\w+$/.test(ext))
    throw Error("Bad asset " + path);
  writeFileSync(dir + "/assets/" + key, data);
  if (ext === "hbc") writeFileSync(dir + "/assets/" + key + ".gz",gzipSync(data));
  return {
    key,
    hash: digest.toString("base64url"),
    fileExtension: "." + ext,
    contentType: mime[ext] || "application/octet-stream",
    url: base + key,
  };
}
const manifest = {
  id: randomUUID(),
  createdAt: new Date().toISOString(),
  runtimeVersion: expo.runtimeVersion,
  launchAsset: add(bundle, "hbc"),
  assets: assets.map((a) => add(a.path, a.ext)),
  metadata: {compressedLaunch:true},
  extra: { expoClient: expo, eas:expo.extra.eas, scopeKey:"@"+expo.owner+"/"+expo.slug },
};
writeFileSync(
  dir + "/" + expo.runtimeVersion + ".json",
  JSON.stringify(manifest),
);
console.log("Prepared Android update", manifest.id, manifest.assets.length);
