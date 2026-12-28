export function mediaRatio(width: number, height: number) {
  return width > 0 && height > 0 && Number.isFinite(width / height)
    ? width / height
    : null;
}
export function pageHeight(
  width: number,
  ratio: number | undefined,
  video: boolean,
) {
  return width / (ratio || (video ? 9 / 16 : 1));
}
