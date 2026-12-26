type Frame = { y: number; height: number };

export function visibleVideo(
  layouts: Map<string, Frame>,
  videos: Set<string>,
  top: number,
  viewport: number,
  recordView?: (id: string) => void,
) {
  let best = 0;
  let active: string | null = null;
  for (const [id, frame] of layouts) {
    const visible = Math.min(frame.y + frame.height, top + viewport) - Math.max(frame.y, top);
    if (visible <= 0 || visible < Math.min(frame.height * 0.35, 140)) continue;
    recordView?.(id);
    if (videos.has(id) && visible > best) {
      active = id;
      best = visible;
    }
  }
  return active;
}

export function nextMediaIndex(index: number, direction: -1 | 1, length: number, video: boolean) {
  if (index < 0 || index >= length) return -1;
  const next = index + direction;
  if (video) return (next + length) % length;
  return next < 0 || next >= length ? -1 : next;
}
