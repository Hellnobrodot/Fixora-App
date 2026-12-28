// Serialize persistence per action while leaving touch feedback synchronous.
const tails = new Map<string, Promise<unknown>>();
export function busy(id: string) {
  return ["like", "save", "share"].some((k) => tails.has(k + id));
}
export function persist(key: string, write: () => Promise<unknown>) {
  const task = (tails.get(key) || Promise.resolve())
    .catch(() => {})
    .then(write);
  tails.set(key, task);
  return task.finally(() => {
    if (tails.get(key) === task) tails.delete(key);
  });
}
