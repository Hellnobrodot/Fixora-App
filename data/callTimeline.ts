export type CallRecord = {
  id: string;
  caller: string;
  callee: string;
  video: boolean;
  created_at: string;
  state: string;
  answered_at?: string | null;
  ended_at?: string | null;
};
export function describeCall(c: CallRecord, user: string, now = Date.now()) {
  const mine = c.caller === user;
  const age = now - Date.parse(c.created_at);
  const missed =
    c.state === "cancelled" ||
    c.state === "declined" ||
    (c.state === "ringing" && age >= 45000);
  let detail =
    c.state === "declined"
      ? "Declined"
      : missed
        ? mine
          ? "No answer"
          : "Missed call"
        : c.state === "ringing"
          ? "Ringing…"
          : c.state === "accepted" && age < 7200000
            ? "In call"
            : "Answered";
  if (c.answered_at && c.ended_at) {
    const duration = Math.max(
      1,
      Math.floor((Date.parse(c.ended_at) - Date.parse(c.answered_at)) / 1000),
    );
    detail =
      (duration >= 60 ? Math.floor(duration / 60) + " min " : "") +
      (duration % 60) +
      " sec";
  }
  return { mine, missed, detail };
}
export function timeline<T extends { created_at: string }>(
  messages: T[],
  calls: CallRecord[],
  repairs: { created_at: string }[] = [],
) {
  return [
    ...messages,
    ...repairs.map((repair) => ({ repair, created_at: repair.created_at })),
    ...calls.map((call) => ({ call, created_at: call.created_at })),
  ].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

export function dayLabel(stamp: string, now = new Date()) {
  const date = new Date(stamp);
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return date.toDateString() === yesterday.toDateString()
    ? "Yesterday"
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
}
export function badgeLabel(count: number) {
  return count > 99 ? "99+" : count > 0 ? String(count) : "";
}
