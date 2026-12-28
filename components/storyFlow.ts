export function canReact(user: string | undefined, author: string) {
  return !!user && !!author && user !== author;
}
export function storyGesture(ms: number, dx: number, dy: number, x: number) {
  if (dy > 90 && dy > Math.abs(dx)) return "close";
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy))
    return dx < 0 ? "next" : "previous";
  if (ms >= 225 || Math.abs(dx) > 14 || Math.abs(dy) > 14) return "resume";
  return x < 0.3 ? "previous" : x > 0.7 ? "next" : "center";
}
