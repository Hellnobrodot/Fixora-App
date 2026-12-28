export function percent(n: number, total: number) {
  return total ? Math.round((100 * n) / total) : 0;
}
export function timeline(
  history: [string, number][],
  start: string,
  end: number,
) {
  const day = 86400000;
  const left = Math.floor(Date.parse(start) / day),
    right = Math.max(left + 1, Math.floor(end / day));
  let sum = 0;
  const points = history.map(([date, n]) => {
    sum += n;
    return {
      x: Math.max(
        0,
        Math.min(
          1,
          (Math.floor(Date.parse(date) / day) - left) / (right - left),
        ),
      ),
      value: sum,
    };
  });
  return [{ x: 0, value: 0 }, ...points, { x: 1, value: sum }];
}
