import Store from "@react-native-async-storage/async-storage";
import { currentAccount, read, save } from "./device";
import { supabase } from "../supabase";

const listeners = new Set<(id: string) => void>();
export function onPostDeleted(fn: (id: string) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export async function deleteOwnPost(id: string) {
  const uid = currentAccount();
  if (!uid) throw Error("Sign in before deleting a post.");
  const { error, data } = await supabase
    .from("posts")
    .delete()
    .eq("id", id)
    .eq("author_id", uid)
    .select("id");
  if (error) throw error;
  if (!data?.length) {
    const check = await supabase
      .from("posts")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (check.error || check.data)
      throw Error("This post could not be deleted. Please retry.");
  }
  if (uid !== currentAccount()) return;
  const key = "public-feed-v2:" + uid;
  const rows = read<any[]>(key);
  if (rows) {
    const next = rows.filter((r) => r.id !== id);
    save(key, next);
    void Store.setItem(key, JSON.stringify(next)).catch(() => {});
  } else void Store.removeItem(key).catch(() => {});
  listeners.forEach((fn) => fn(id));
}
