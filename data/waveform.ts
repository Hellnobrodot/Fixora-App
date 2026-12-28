// One hexadecimal peak per bar, embedded inside the encrypted message.
export function encodePeaks(samples: number[], bars = 36) {
  if (!samples.length) return "";
  return Array.from({ length: bars }, (_, i) => {
    const start = Math.floor((i * samples.length) / bars);
    const end = Math.max(
      start + 1,
      Math.floor(((i + 1) * samples.length) / bars),
    );
    let peak = 0;
    for (let j = start; j < end; j++) peak = Math.max(peak, samples[j]);
    return Math.max(
      0,
      Math.min(15, Math.round(((peak - 3) * 15) / 23)),
    ).toString(16);
  }).join("");
}
export function decodePeaks(value = "") {
  return /^[0-9a-f]{36}$/.test(value)
    ? Array.from(value, (v) => 3 + parseInt(v, 16) * 1.55)
    : Array(36).fill(4);
}
export function clock(seconds: number) {
  const n = Math.floor(Math.max(0, seconds || 0));
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
