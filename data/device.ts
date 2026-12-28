import { Directory, File, Paths } from "expo-file-system";
import { getRandomBytes } from "expo-crypto";
import { Buffer } from "buffer";
import { secretbox, hash } from "tweetnacl";

// Per-installation sandbox. Do not put conversation contents in AsyncStorage.
let account = "";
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
  account = uid;
  if (old) {
    try {
      const d = directory(old);
      if (d.exists) d.delete();
    } catch {}
  }
  media.clear();
  queue.length = 0;
  listeners.forEach((fn) => fn());
}
function digest(s: string) {
  return Buffer.from(hash(Buffer.from(s)))
    .subarray(0, 18)
    .toString("hex");
}
function file(key: string, uid = account) {
  return new File(directory(uid), digest(key));
}
function deviceKey() {
  const f = file("local-key");
  if (!f.exists) f.write(getRandomBytes(32));
  return f.bytesSync();
}
export function readBytes(key: string) {
  if (!account) return;
  try {
    const f = file(key);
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
    tmp.write(out);
    if (f.exists) f.delete();
    tmp.move(f);
  } catch {}
}
export function read<T>(key: string): T | undefined {
  const data = readBytes(key);
  if (data)
    try {
      return JSON.parse(Buffer.from(data).toString());
    } catch {}
}
export function save(key: string, value: unknown, uid = account) {
  if (uid && uid === account)
    try {
      writeBytes(key, Buffer.from(JSON.stringify(value)), uid);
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
const media = new Map<string, string>();
const queue: (() => Promise<void>)[] = [];
const pending = new Set<string>();
let running = 0;
function drain() {
  while (running < 3 && queue.length) {
    running++;
    queue.shift()!().finally(() => {
      running--;
      drain();
    });
  }
}
export function localMedia(url: string) {
  if (!account || !/^https:\/\//i.test(url) || url.includes(".m3u8"))
    return url;
  const cached = media.get(url);
  if (cached) return cached;
  const uid = account,
    key = uid + url;
  if (pending.has(key)) return url;
  try {
    const dest = new File(
      directory(uid),
      digest(url) +
        "." +
        (url
          .split("?")[0]
          .match(/\.(mp4|m4v|mov|jpg|jpeg|png|webp|gif)$/i)?.[1] || "jpg"),
    );
    if (dest.exists && dest.size) {
      media.set(url, dest.uri);
      return dest.uri;
    }
    pending.add(key);
    queue.push(async () => {
      const temp = new File(Paths.cache, "fetch-" + digest(key));
      try {
        if (uid !== account) return;
        await File.downloadFileAsync(url, temp, { idempotent: true });
        if (
          account !== uid ||
          !temp.size ||
          temp.size > 20 * 1024 * 1024 ||
          Paths.availableDiskSpace < 200 * 1024 * 1024
        )
          return;
        const d = directory(uid);
        if (!d.exists) d.create({ idempotent: true, intermediates: true });
        temp.move(dest);
        media.set(url, dest.uri);
      } catch {
      } finally {
        pending.delete(key);
        try {
          if (temp.uri !== dest.uri && temp.exists) temp.delete();
        } catch {}
      }
    });
    setTimeout(drain, 0);
  } catch {}
  return url;
}
