import { protectedKey } from "./sessionStorage";
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { getRandomBytes } from "expo-crypto";
import { Buffer } from "buffer";
import { secretbox, hash } from "tweetnacl";

// Per-installation sandbox. Do not put conversation contents in AsyncStorage.
let account = "";
// Bound the in-memory copy of frequently read JSON. Parse fresh objects for each caller.
const hot = new Map<string,string>();
function remember(key:string, raw:string){
  hot.delete(key);
  if(raw.length>64000)return;
  if(hot.size>=32)hot.delete(hot.keys().next().value!);
  hot.set(key,raw);
}
const digests = new Map<string,string>();
let pinnedUrls: Set<string> | undefined;
let cachedKey: Uint8Array | undefined;
const listeners = new Set<() => void>();
export function currentAccount() {
  return account;
}
export function onAccount(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function directory(uid: string) {
  return new Directory(Paths.document, "offline-v1-" + uid);
}
export function activate(uid: string) {
  if (uid === account) return;
  const old = account;
  hot.clear();
  digests.clear();
  pinnedUrls=undefined;
  account = uid;
  cachedKey = undefined;
  if (old) {
    try {
      const d = directory(old);
      if (d.exists) d.delete();
    } catch {}
  }

  listeners.forEach((fn) => fn());
}
function digest(s: string) {
  const hit=digests.get(s);
  if(hit)return hit;
  const result=Buffer.from(hash(Buffer.from(s)).slice(0, 18)).toString("hex");
  if(digests.size>=256)digests.delete(digests.keys().next().value!);
  if(s.length<1024)digests.set(s,result);
  return result;
}
function file(key: string, uid = account) {
  return new File(directory(uid), digest(key));
}
function deviceKey() {
  if (cachedKey) return cachedKey;
  const f = file("local-key");
  if (Platform.OS !== "web") {
    const key = protectedKey(
      "cache." + digest(account),
      f.exists ? f.bytesSync() : undefined,
    );
    if (f.exists) f.delete();
    return (cachedKey = key);
  }
  if (!f.exists) f.write(getRandomBytes(32));
  return f.bytesSync();
}
export function readBytes(key: string) {
  if (!account) return;
  try {
    let f = file(key);
    if (!f.exists) f = file("backup:" + key);
    if (!f.exists) return;
    const b = f.bytesSync();
    return (
      secretbox.open(b.slice(24), b.slice(0, 24), deviceKey()) || undefined
    );
  } catch {
    return;
  }
}
export function writeBytes(key: string, bytes: Uint8Array, uid = account) {
  if (!uid || uid !== account) return;
  try {
    const d = directory(uid);
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const f = file(key),
      nonce = getRandomBytes(24);
    const data = secretbox(bytes, nonce, deviceKey());
    const out = new Uint8Array(data.length + 24);
    out.set(nonce);
    out.set(data, 24);
    const tmp = file("pending:" + key);
    // Some native bridges cannot write a TypedArray directly. Base64 is
    // decoded by the filesystem module, so the encrypted format stays identical.
    try {
      tmp.write(out);
      if (tmp.size !== out.length) throw Error("Incomplete write");
    } catch {
      tmp.write(Buffer.from(out).toString("base64"), {encoding:"base64"});
      if (tmp.size !== out.length) return;
    }
    const backup=file("backup:"+key);
    if (f.exists) {
      if (backup.exists) backup.delete();
      file(key).move(backup);
    }
    try {
      tmp.move(f);
    } catch {
      // A native rename failure must not discard the last committed copy.
      if (!f.exists && backup.exists) backup.move(f);
      return;
    }
    try { if (backup.exists) backup.delete(); } catch {}
    hot.delete(key);
    return true;
  } catch {}
}
export function read<T>(key: string): T | undefined {
  if(account && hot.has(key))return JSON.parse(hot.get(key)!);
  const data = readBytes(key);
  if (data)
    try {
      const raw=Buffer.from(data).toString();
      const value=JSON.parse(raw);
      remember(key,raw);
      return value;
    } catch {}
}
export function save(key: string, value: unknown, uid = account) {
  if (uid && uid === account)
    try {
      const raw=JSON.stringify(value);
      if(raw!==undefined && hot.get(key)===raw)return true;
      if(writeBytes(key, Buffer.from(raw), uid)){remember(key,raw);return true;}
    } catch {}
}
export class StoredMap<T> extends Map<string, T> {
  constructor(private group: string) {
    super();
    onAccount(() => this.clear());
  }
  get(k: string) {
    const hot = super.get(k);
    if (hot !== undefined) return hot;
    if (!account || !k.startsWith(account)) return;
    const cold = read<T>(this.group + k);
    if (cold !== undefined) super.set(k, cold);
    return cold;
  }
  set(k: string, v: T) {
    if (account && k.startsWith(account)) save(this.group + k, v);
    return super.set(k, v);
  }
}

// Consult one small per-user index before rendering a grid. Legacy files
// can still be checked on a native image load failure.
export function pinnedCover(url:string) {
  if(!account)return;
  pinnedUrls ??= new Set(read<string[]>("cover-index")||[]);
  if (pinnedUrls.has(url)) return offlineCopy(url);
}
export function offlineCopy(url: string) {
  if (!account || !/^https:\/\//i.test(url)) return;
  try {
    const key = digest(url);
    const pinned = new File(directory(account), key + ".cover");
    if (pinned.exists && pinned.size) return pinned.uri;
    const ext =
      url.split("?")[0].match(/\.(mp4|m4v|mov|jpg|jpeg|png|webp|gif)$/i)?.[1] ||
      "jpg";
    const dest = new File(directory(account), key + "." + ext);
    if (dest.exists && dest.size > 0) return dest.uri;
  } catch {}
}

// Only public, versioned profile and listing artwork belongs in this small
// restart cache. Private media and signed URLs never enter it.
export async function pinCovers(
  uid: string,
  sources: unknown[],
  active: () => boolean,
) {
  const urls = [
    ...new Set(
      sources.filter(
        (v): v is string =>
          typeof v === "string" &&
          /^https:\/\/[^/]+\/storage\/v1\/object\/public\/(avatars|product-media)\/[^?#]+\.(png|webp|jpe?g)$/i.test(
            v,
          ),
      ),
    ),
  ].slice(0, 14);
  if (!urls.length || uid !== account || !active()) return;
  const dir = directory(uid);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const wanted = new Set(urls.map((url) => digest(url) + ".cover"));
  for (const entry of dir.list()) {
    if (entry.name.endsWith(".cover") && !wanted.has(entry.name))
      entry.delete();
  }
  for (const url of urls) {
    if (uid !== account || !active()) return;
    const dest = new File(dir, digest(url) + ".cover");
    if (dest.exists && dest.size) continue;
    const tmp = new File(Paths.cache, "art-" + digest(uid + url) + ".part");
    try {
      await File.downloadFileAsync(url, tmp, { idempotent: true });
      if (
        uid === account &&
        active() &&
        tmp.size > 0 &&
        tmp.size <= 2 * 1024 * 1024
      )
        tmp.move(dest);
    } catch {
      // A failed cover must not stop the rest of the warm-up.
    } finally {
      if (tmp.uri !== dest.uri && tmp.exists) tmp.delete();
    }
  }
  if (uid===account && active()) {
    pinnedUrls = new Set(urls);
    save("cover-index",urls,uid);
  }
}
