// Public, read-only Expo Updates endpoint. Only the Android test runtime can match.
const base = "https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/android-ota/";
Deno.serve(async request => {
  const runtime = request.headers.get("expo-runtime-version"); if (runtime !== "fixora-android-3" && runtime !== "fixora-android-4" && runtime !== "fixora-android-5" && runtime !== "fixora-android-6") return new Response(null,{status:204});
  const headers = {
    "expo-protocol-version": "1",
    "expo-sfv-version": "0",
    "cache-control": "no-store",
    "content-type": "application/expo+json",
  };
  const empty = () => new Response(null, {status:204, headers});
  const key = request.headers.get('apikey') || '';
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('') !== '977c13a93f62caa533300902b1dca21fd52bed5ced0fbd83c8a1fb63c796e91c') return new Response(null,{status:401});
  if (request.method !== "GET" || request.headers.get("expo-platform") !== "android" ||
      request.headers.get("expo-runtime-version") !== runtime) return empty();
  const res = await fetch(base + runtime + ".json", {signal:AbortSignal.timeout(8000)});
  if (res.status === 404) return empty();
  if (!res.ok) return new Response(null,{status:502,headers});
  const data = await res.json();
  if (data.runtimeVersion !== runtime || data.id === request.headers.get("expo-current-update-id")) return empty();
  if (![data.launchAsset,...data.assets].every(a => a.url === base+"assets/"+a.key &&
      /^[a-f0-9]{32,64}$/.test(a.key) && a.hash)) return new Response(null,{status:502,headers});
  return new Response(JSON.stringify(data),{headers});
});
