// Configure a disposable checkout only. Production EAS releases keep their own channel.
const config = require("../app.json");
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!key?.startsWith("sb_publishable_"))
  throw Error("Missing mobile publishable key");
config.expo.android.package = "com.fixora.standalone";
config.expo.android.versionCode = 3;
config.expo.scheme = "fixora-standalone";
config.expo.runtimeVersion = "fixora-android-3";
config.expo.updates = {
  enabled: true,
  url: "https://epnlgpakpkydkcfhjohl.supabase.co/functions/v1/fixora-updates",
  requestHeaders: { apikey: key },
  checkAutomatically: "ON_LOAD",
  fallbackToCacheTimeout: 1500,
};
require("fs").writeFileSync("app.json", JSON.stringify(config));
