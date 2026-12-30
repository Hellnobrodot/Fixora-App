import {StoredMap,readBytes,writeBytes,currentAccount} from "./device"
import { supabase } from "../supabase";
import { secretbox } from "tweetnacl";
import { getRandomBytesAsync, randomUUID } from "expo-crypto";
import { Buffer } from "buffer";
import { File, Paths } from "expo-file-system";
const keys = new Map<string, Promise<Uint8Array>>();
export const threads = new StoredMap<any[]>("thread:");
export const inbox = new StoredMap<any[]>("inbox:");
export const profiles = new StoredMap<any>("profile:");
let activeUser:string|undefined;
supabase.auth.onAuthStateChange((event,session) => {
  activeUser=session?.user.id;
  if (event === "SIGNED_OUT") {
    keys.clear();
    threads.clear();
    inbox.clear();
    profiles.clear();
  }
});
async function key(thread: string) {
  const user = activeUser || (await supabase.auth.getSession()).data.session?.user.id;
  if (!user) throw Error("Sign in to read messages");
  const id = user + thread;
  if (!keys.has(id))
    keys.set(
      id,
      (async () => {
        const { data, error } = thread.startsWith("g_")?await supabase.rpc("fixora_groups",{action:"media_key",gid:thread.split("_")[1],version:Number(thread.split("_")[2])}): await supabase.rpc("fixora_chat_key", {
          thread,
        });
        if (error) throw error;
        return Buffer.from(data, "base64");
      })().catch((e) => {
        keys.delete(id);
        throw e;
      }),
    );
  return keys.get(id)!;
}
async function seal(thread: string, bytes: Uint8Array) {
  const nonce = await getRandomBytesAsync(24);
  return Buffer.concat([nonce, secretbox(bytes, nonce, await key(thread))]);
}
async function open(thread: string, bytes: Uint8Array) {
  const plain = secretbox.open(
    bytes.subarray(24),
    bytes.subarray(0, 24),
    await key(thread),
  );
  if (!plain) throw Error("Invalid encrypted message");
  return plain;
}
export async function encodeGroupBody(room:string,version:number,user:string,body:string){
 const payload=Buffer.from(JSON.stringify([room,user,body]))
 return (await seal("g_"+room+"_"+version,payload)).toString("base64")
}
export async function encodeBody(thread: string, sender: string, body: string) {
  return (
    "fx1:" +
    (
      await seal(thread, Buffer.from(JSON.stringify({ thread, sender, body })))
    ).toString("base64")
  );
}
export async function decodeBody(thread: string, row: any) {
  if (!row.body?.startsWith("fx1:")) return row.body;
  try {
    const m = JSON.parse(
      Buffer.from(
        await open(thread, Buffer.from(row.body.slice(4), "base64")),
      ).toString(),
    );
    if (
      m.thread === thread &&
      m.sender === row.sender_id &&
      typeof m.body === "string"
    )
      return m.body;
  } catch {}
  return "🔒 Unable to open message";
}
export async function upload(thread: string, uri: string, type: string) {
  const uid=currentAccount();const file = new File(uri);
  if (file.size > 8000000) throw Error("Choose a file under 8 MB");
  const path = thread + "/" + randomUUID();
  const clear=await file.bytes();const data = await seal(thread,clear);
  const { error } = await supabase.storage
    .from(thread.startsWith("g_")?"group-files":"fixora-chat")
    .upload(path, new Uint8Array(data).buffer, {
      contentType: "application/octet-stream",
    });
  if (error) throw error;
  writeBytes("chat-file:"+path,clear,uid);
  return "fxmedia:" + type + ":" + path;
}
export async function download(thread: string, path: string, voice: boolean) {
  if (!path.startsWith(thread + "/")) throw Error("Wrong conversation");
  const uid=currentAccount()
  let bytes=readBytes("chat-file:"+path)
  if(!bytes){
  const { data, error } = await supabase.storage
    .from(thread.startsWith("g_")?"group-files":"fixora-chat")
    .createSignedUrl(path, 60);
  if (error) throw error;
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw Error("Media unavailable");
  bytes = await open(thread, new Uint8Array(await res.arrayBuffer()));
  if(uid!==currentAccount())throw Error("Conversation closed")
  writeBytes("chat-file:"+path,bytes,uid)
  }
  const file = new File(Paths.cache, randomUUID() + (voice ? ".m4a" : ".jpg"));
  file.write(bytes);
  return file;
}
export function receipt(thread: string, stamp: string, seen: boolean) {
  return supabase
    .rpc("fixora_receipt", { thread, stamp, seen })
    .then(({ error }) => {
      if (error) console.warn(error.message);
    });
}
