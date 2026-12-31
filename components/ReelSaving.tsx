import {Switch} from "./GlassSwitch";
import {Dialog as Alert} from "./Dialogs"
import Store from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {  Platform,  Text, View } from "react-native";
import { useAuth } from "../data/AuthContext";
import type { ImagePickerAsset } from "expo-image-picker";
const key = (id: string) => "video-export:" + id;
export async function saveReels(id: string, files: ImagePickerAsset[]) {
  if (
    !id ||
    Platform.OS !== "android" ||
    !files.some((f) => f.type === "video")
  )
    return;
  try {
    const folder = await Store.getItem(key(id));
    if (!folder) return;
    const fs = await import("expo-file-system/legacy");
    for (const file of files) {
      if (file.type !== "video") continue;
      // The SDK 54 legacy SAF bridge requires one base64 payload. Bound memory on low-end devices.
      const info = await fs.getInfoAsync(file.uri);
      if (!info.exists || info.size > 20 * 1024 * 1024)
        throw Error(
          "Automatic copies support videos up to 20 MB. Keep your original for larger videos.",
        );
      const bytes = await fs.readAsStringAsync(file.uri, {
        encoding: fs.EncodingType.Base64,
      });
      const uri = await fs.StorageAccessFramework.createFileAsync(
        folder,
        "Brelap-" + Date.now(),
        file.mimeType || "video/mp4",
      );
      await fs.writeAsStringAsync(uri, bytes, {
        encoding: fs.EncodingType.Base64,
      });
    }
  } catch (e: any) {
    Alert.alert(
      "Post published, video copy unavailable",
      e.message || "Choose your folder again in Settings.",
    );
  }
}
export function ReelSaving() {
  const id = useAuth().session?.user.id;
  const [enabled, set] = useState(false),
    [busy, lock] = useState(false);
  useEffect(() => {
    if (id)
      Store.getItem(key(id))
        .then((value) => set(!!value))
        .catch(() => {});
  }, [id]);
  if (!id || Platform.OS !== "android") return null;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 16,
      }}
    >
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={{ fontSize: 16, fontWeight: "700" }}>
          Save reels to device
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: "#515860" }}>
          Copy videos up to 20 MB to your chosen folder when you publish them.
        </Text>
      </View>
      <Switch
        value={enabled}
        disabled={busy}
        onValueChange={async (value) => {
          lock(true);
          try {
            if (value) {
              const fs = await import("expo-file-system/legacy");
              const access =
                await fs.StorageAccessFramework.requestDirectoryPermissionsAsync();
              if (!access.granted) return;
              await Store.setItem(key(id), access.directoryUri);
            } else await Store.removeItem(key(id));
            set(value);
          } catch {
            Alert.alert(
              "Could not change video saving",
              "Choose a writable folder on your device.",
            );
          } finally {
            lock(false);
          }
        }}
      />
    </View>
  );
}
