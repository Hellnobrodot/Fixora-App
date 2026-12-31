export type FeedSignal = { post_id: string; points: number; excluded: boolean };
type Candidate = {
  id: string; author_id?: string; created_at: string; body?: string;
  username?: string; full_name?: string; is_test?: boolean; feedSignal?: FeedSignal;
  liked_by_me?: boolean; saved_by_me?: boolean; reposted_by_me?: boolean;
};

function fixture(row: Candidate) {
  const testName = /^(?:(?:fixora|brelap)[ ._-]*)?(?:test(?:er|ing)?|demo|fixture|qa)(?:[ ._-]*(?:account|user|vendor|repairer|seller|buyer|bot))?[ ._-]*\d*$/i;
  return row.is_test || row.feedSignal?.excluded ||
    [row.username, row.full_name].some(name => testName.test(name?.trim() || "")) ||
    /^(?:\[(?:test|fixture|qa)\]|(?:test(?:ing)?(?: post)?|dummy post|lorem ipsum)[\s.!\d]*$)/i.test(row.body?.trim() || "");
}

// Rank fixed windows so loading another page never moves already displayed posts.
// Raw client counters and verification badges are deliberately not ranking inputs.
export function forYou<T extends Candidate>(rows: T[], following: ReadonlySet<string> | null, now = Date.now(), prefs?:{stem:boolean;topics:string[];discovery:number}): T[] {
  const result: T[] = [];
  const seen = new Set<string>();
  const copies = new Set<string>();
  for (let start = 0; start < rows.length; start += 12) {
    const pool = rows.slice(start, start + 12).flatMap(row => {
      const age = (now - Date.parse(row.created_at)) / 3600000;
      if (!row.id || seen.has(row.id) || fixture(row) || !Number.isFinite(age) || age < -0.1) return [];
      seen.add(row.id);
      const text = row.body?.trim().toLowerCase().replace(/\s+/g, " ") || "";
      const key = row.author_id + ":" + text;
      const duplicate = text.length >= 24 && copies.has(key);
      copies.add(key);
      const signal = row.feedSignal?.points;
      const trusted = typeof signal === "number" && Number.isFinite(signal) ? Math.max(-8, Math.min(32, signal)) : 0;
      const affinity = following?.has(row.author_id || "") ? 6 : 0;
      const seenCost = row.liked_by_me || row.saved_by_me || row.reposted_by_me ? 4 : 0;
      const topic=prefs?.topics.some(t=>text.includes(t.toLowerCase())) || (prefs?.stem&&/\b(science|tech|technology|engineering|maths?|physics|robotics|coding)\b/.test(text));
      const score = trusted + ((prefs?.discovery||0)>now?0:affinity) + (topic?8:0) - seenCost - (duplicate ? 22 : 0) - 10 * Math.log2(1 + Math.max(0, age) / 12);
      return [{ row, score }];
    });
    while (pool.length) {
      const recent = result.slice(-3);
      const value = (item: typeof pool[number]) => item.score - 16 * recent.filter(p => p.author_id === item.row.author_id).length;
      let best = 0;
      for (let i = 1; i < pool.length; i++) if (value(pool[i]) > value(pool[best])) best = i;
      result.push(pool.splice(best, 1)[0].row);
    }
  }
  return result;
}
