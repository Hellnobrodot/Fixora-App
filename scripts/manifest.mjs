import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
const { expo } = JSON.parse(readFileSync("app.json"));
if (
  expo.runtimeVersion !== "fixora-android-5" ||
  expo.android.package !== "com.fixora.standalone"
)
  throw Error("Use the test runtime only");
const dir = process.argv[2];
mkdirSync(dir + "/assets", { recursive: true });
const base =
  "https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/android-ota/assets/";
const { bundle, assets } = JSON.parse(readFileSync("dist/metadata.json"))
  .fileMetadata.android;
const mime = {
  wav: "audio/wav",
  ttf: "font/ttf",
  otf: "font/otf",
  png: "image/png",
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
  metadata: {},
  extra: { expoClient: expo },
};
writeFileSync(
  dir + "/" + expo.runtimeVersion + ".json",
  JSON.stringify(manifest),
);
console.log("Prepared Android update", manifest.id, manifest.assets.length);
