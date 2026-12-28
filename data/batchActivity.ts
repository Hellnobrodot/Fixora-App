export type Activity = {
  post_id: string;
  likes: number;
  comments: number;
  reposts: number;
  liked: boolean;
  reposted: boolean;
  saved: boolean;
  preview?: unknown;
};

// Coalesce a render's requests without keeping stale interaction state.
export function batchActivity(
  fetchRows: (ids: string[]) => Promise<Activity[]>,
) {
  type Subscriber = {
    resolve: (value: Activity) => void;
    reject: (error: unknown) => void;
  };
  let queue = new Map<string, Subscriber[]>();
  async function flush() {
    const current = queue;
    queue = new Map();
    try {
      const rows = new Map(
        (await fetchRows([...current.keys()])).map((row) => [row.post_id, row]),
      );
      current.forEach((group, id) => {
        const row = rows.get(id);
        for (const request of group) {
          if (row) request.resolve(row);
          else request.reject(Error("Post unavailable"));
        }
      });
    } catch (error) {
      current.forEach((group) => group.forEach((item) => item.reject(error)));
    }
  }
  return function read(id: string) {
    return new Promise<Activity>((resolve, reject) => {
      if (!queue.size) setTimeout(flush, 12);
      const group = queue.get(id) || [];
      group.push({ resolve, reject });
      queue.set(id, group);
      if (queue.size === 100) void flush();
    });
  };
}
