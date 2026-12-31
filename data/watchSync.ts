import { currentAccount, onAccount, read, save } from "./device";
import { supabase } from "../supabase";
export type Watch = {
  product: string | null;
  service: string | null;
  p: any;
  o: any;
};
export type Change = {
  field: "product" | "service";
  id: string;
  wanted: boolean;
  row: Watch;
};
let changes: Change[] | undefined;
let running = false;
let generation = 0;
onAccount(() => {
  changes = undefined;
  generation++;
  running = false;
});
export function watchChanges() {
  return (changes ??= read<Change[]>("watch-changes") || []);
}
export function stageWatch(uid: string, next: Change) {
  if (!uid || uid !== currentAccount()) return false;
  const updated = [
    ...watchChanges().filter((c) => c.field !== next.field || c.id !== next.id),
    next,
  ];
  if (!save("watch-changes", updated, uid)) return false;
  changes = updated;
  return true;
}
export function overlayWatches(rows: Watch[]) {
  const edits = watchChanges();
  if (!edits.length) return rows;
  const dirty = new Set(edits.map((c) => c.field + ":" + c.id));
  return [
    ...edits
      .filter((c) => c.wanted)
      .reverse()
      .map((c) => c.row),
    ...rows.filter(
      (r) =>
        !dirty.has(r.product ? "product:" + r.product : "service:" + r.service),
    ),
  ];
}
export async function flushWatches(
  uid: string,
  applied: (c: Change, ok: boolean) => void,
) {
  if (!uid || uid !== currentAccount() || running || !watchChanges().length)
    return;
  running = true;
  const epoch = generation;
  try {
    while (
      epoch === generation &&
      uid === currentAccount() &&
      watchChanges().length
    ) {
      const edit = watchChanges()[0];
      const session = await supabase.auth.getSession();
      if (
        generation !== epoch ||
        session.data.session?.user.id !== uid ||
        currentAccount() !== uid
      )
        return;
      const table = supabase.from("fixora_watches");
      const response = await (edit.wanted
        ? table.insert(
            edit.field === "product"
              ? { product: edit.id }
              : { service: edit.id },
          )
        : table.delete().eq("member", uid).eq(edit.field, edit.id));
      if (epoch !== generation || currentAccount() !== uid) return;
      const ok =
        !response.error || (edit.wanted && response.error.code === "23505");
      if (
        !ok &&
        (!response.status ||
          response.status >= 500 ||
          [401, 408, 429].includes(response.status))
      )
        return;
      if (!watchChanges().includes(edit)) continue;
      changes = watchChanges().filter((c) => c !== edit);
      applied(edit, ok);
      save("watch-changes", changes, uid);
    }
  } catch {
    // Transport errors leave the last intent on disk for the reconnect check.
  } finally {
    if (epoch === generation) running = false;
  }
}
