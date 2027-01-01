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
  const bundle = new URL(request.url).searchParams.get("bundle");
  if (bundle !== null) {
    if (!/^[a-f0-9]{64}$/.test(bundle)) return new Response(null,{status:400});
    const gzip = /\bgzip\b/i.test(request.headers.get("accept-encoding") || "");
    const src = base + "assets/" + bundle;
    let asset = await fetch(src + (gzip ? ".gz" : ""),{signal:AbortSignal.timeout(20000)});
    const compressed = gzip && asset.ok;
    if (gzip && !asset.ok) {
      await asset.body?.cancel();
      asset = await fetch(src,{signal:AbortSignal.timeout(20000)});
    }
    if (!asset.ok) return new Response(null,{status:502});
    console.log("Android bundle requested", bundle.slice(0,8), compressed);
    const h=new Headers({"content-type":"application/octet-stream","vary":"Accept-Encoding","cache-control":"private, max-age=86400"});
    if (compressed) h.set("content-encoding","gzip");
    return new Response(asset.body,{headers:h});
  }
  const res = await fetch(base + runtime + ".json?minute=" + Math.floor(Date.now()/60000), {signal:AbortSignal.timeout(8000)});
  if (res.status === 404) return empty();
  if (!res.ok) return new Response(null,{status:502,headers});
  let data = await res.json();
  // Some GitHub edges still serve the previous branch head even with a query string.
  // Only advance that exact release. Leave newer manifests untouched.
  if (runtime === "fixora-android-6" && data.id === "d9f57774-4915-4375-9a5b-6bf363035058") {
    const pinned = base.replace("/android-ota/","/77fd618b3942cb431de946378be3d31e90281765/");
    const fresh = await fetch(pinned + runtime + ".json",{signal:AbortSignal.timeout(4000)}).catch(()=>null);
    if (fresh?.ok) data = await fresh.json();
  }
  const current=request.headers.get("expo-current-update-id") || "";
  console.log("Android update check",runtime,/^[a-f0-9-]{36}$/i.test(current)?current.slice(0,8):"unknown",data.id.slice(0,8));
  if (data.runtimeVersion !== runtime || data.id === request.headers.get("expo-current-update-id")) return empty();
  if (![data.launchAsset,...data.assets].every(a => a.url === base+"assets/"+a.key &&
      /^[a-f0-9]{32,64}$/.test(a.key) && a.hash)) return new Response(null,{status:502,headers});
  if (data.metadata?.compressedLaunch === true && /^[a-f0-9]{64}$/.test(data.launchAsset.key)) {
    data.launchAsset.url = Deno.env.get("SUPABASE_URL") + "/functions/v1/fixora-updates?bundle=" + data.launchAsset.key;
  }
  return new Response(JSON.stringify(data),{headers});
});
