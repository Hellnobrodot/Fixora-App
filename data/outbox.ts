import { randomUUID } from "expo-crypto";
import { currentAccount, onAccount, read, save } from "./device";
import { threads, encodeBody, encodeGroupBody } from "./chat";
import { supabase } from "../supabase";
import { sentSound } from "./chatSound";

type Pending = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  is_mine: true;
  pending: true;
  failed?: boolean;
  epoch?: number;
};
const key = "chat-outbox-v1";
let queue: Pending[] = [],
  running = false;
const watchers = new Set<(sent?: any) => void>();
function notify(sent?: any) {
  for (const fn of watchers) fn(sent);
}
onAccount(() => {
  queue = read<Pending[]>(key) || [];
  notify();
});
export function listenQueue(fn: (sent?: any) => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}
export function queued(user: string) {
  return currentAccount() === user ? queue : [];
}
function commit(next: Pending[], sent?: any) {
  if (!save(key, next))
    throw Error("Couldn’t save message. Check available storage.");
  queue = next;
  notify(sent);
}
export async function enqueue(
  user: string,
  thread: string,
  body: string,
  epoch?: number,
) {
  if (!user || currentAccount() !== user || !body.trim())
    throw Error("Conversation unavailable");
  const item:Pending={
      sender_id: user,
      conversation_id: thread,
      id: randomUUID(),
      epoch,
      body: body.trim(),
      created_at: new Date().toISOString(),
      is_mine: true,
      pending: true,
    };
  const next=[...queue,item];
  if(save(key,next)){
    queue=next;
    notify();
    void flush();
    return;
  }
  // No durable copy. Keep the draft until the encrypted insert is confirmed.
  if(queue.some(m=>m.conversation_id===thread && !m.failed))
    throw Error("Earlier messages are still pending. Try again shortly.");
  try {
    const row=await transmit(item,true);
    if(row?.id!==item.id || currentAccount()!==user)throw Error();
    notify({...item,pending:false});
    if(!epoch)void sentSound(user);
  } catch {
    throw Error("Couldn’t confirm delivery. Check the chat before retrying.");
  }
}
export function discardFailed(id: string) {
  if (queue.some((m) => m.failed && m.id === id))
    commit(queue.filter((m) => m.id !== id));
}
export function retryPending(id: string) {
  if (!queue.some((m) => m.id === id && m.failed)) return;
  commit(queue.map((m) => (m.id === id ? { ...m, failed: false } : m)));
  void flush();
}
async function transmit(m: Pending,direct=false) {
  const active=()=>direct ? currentAccount()===m.sender_id : queue.includes(m);
  const { id, sender_id, conversation_id } = m;
  const session = await supabase.auth.getSession();
  if (session.data.session?.user.id !== sender_id) return;
  if (m.epoch) {
    const ciphertext = await encodeGroupBody(
      conversation_id,
      m.epoch,
      sender_id,
      m.body,
    );
    if (!active()) return;
    const { data, error } = await supabase.rpc("brelap_group_send", {
      request_id: id,
      room_id: conversation_id,
      ciphertext,
      key_version: m.epoch,
    });
    if (error) throw error;
    return data === true ? { id } : undefined;
  }
  const body = await encodeBody(conversation_id, sender_id, m.body);
  if (!active()) return;
  const result = await supabase
    .from("messages")
    .insert({ id, sender_id, conversation_id, body, message_type: "text" })
    .select()
    .single();
  // A lost response can mean the original insert already committed.
  if (result.error?.code === "23505") {
    const prior = await supabase
      .from("messages")
      .select("*")
      .eq("id", id)
      .eq("sender_id", sender_id)
      .eq("conversation_id", conversation_id)
      .single();
    if (prior.error) throw prior.error;
    return prior.data;
  }
  if (result.error) throw result.error;
  return result.data;
}
export async function flush() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const m = queue.find((x) => !x.failed);
      if (!m || m.sender_id !== currentAccount()) break;
      try {
        const row = await transmit(m);
        if (!queue.includes(m) || !row || row.id !== m.id) break;
        if (m.epoch) {
          commit(
            queue.filter((x) => x !== m),
            { ...m, pending: false },
          );
          continue;
        }
        const sent = {
          ...row,
          envelope: row.body,
          body: m.body,
          is_mine: true,
        };
        const k = m.sender_id + m.conversation_id;
        const cached = threads.get(k) || [];
        if (!cached.some((r) => r.id === m.id))
          threads.set(k, [...cached.slice(-499), sent]);
        commit(
          queue.filter((x) => x !== m),
          sent,
        );
        void sentSound(m.sender_id);
      } catch (e: any) {
        if (!queue.includes(m) || !/^(22|23|42|P0)/.test(e?.code || "")) break;
        commit(queue.map((x) => (x === m ? { ...x, failed: true } : x)));
      }
    }
  } catch {
    /* Keep the durable copy for a later attempt. */
  } finally {
    running = false;
  }
}
