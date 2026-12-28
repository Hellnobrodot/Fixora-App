const types: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
};
export function storyMedia(
  kind: "image" | "video",
  asset: {
    mimeType?: string | null;
    fileSize?: number;
    uri: string;
    fileName?: string | null;
  },
) {
  if ((asset.fileSize || 0) > 15 * 1024 ** 2)
    throw Error(
      "Select a file up to 15 MB. Trim longer videos before sharing.",
    );
  const ext = (asset.uri.split("?")[0].split(".").pop() || "").toLowerCase();
  const inferred = Object.keys(types).find((key) => types[key] === ext);
  const mime = (
    inferred ||
    asset.mimeType ||
    (kind === "image" ? "image/jpeg" : "video/mp4")
  )
    .toLowerCase()
    .replace("image/jpg", "image/jpeg");
  if (!types[mime] || !mime.startsWith(kind + "/"))
    throw Error("Choose a JPEG, PNG, WebP or MP4 file.");
  return { mimeType: mime, extension: types[mime] };
}
