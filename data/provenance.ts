// Only explicit provenance markers. Camera model, filename and appearance are not evidence.
export function generatedMetadata(
  exif?: Record<string, unknown> | null,
  embedded = "",
) {
  const source = [
    exif?.Software,
    exif?.DigitalSourceType,
    exif?.UserComment,
    embedded,
  ].join(" ");
  return /(?:digitalsourcetype\/trainedAlgorithmicMedia|digitalSourceType[\s"':=]+trainedAlgorithmicMedia|AI[- ]generated[ :]+(?:true|yes)|^(?:Midjourney|DALL[· -]?E|Stable Diffusion)(?:\s|$))/i.test(
    source,
  );
}
