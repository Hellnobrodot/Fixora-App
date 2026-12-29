import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getOrCreateConversation } from "../data/fixoraRepository";
import { colors } from "../constants/theme";
import { useDial } from "./Calls";
import { Dialog } from "./Dialogs";
import { Pressable } from "./TouchFeedback";

export function ShopContact({
  seller,
  shop,
}: {
  seller?: string;
  shop: string;
}) {
  const router = useRouter(),
    dial = useDial();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  if (!seller) return null;
  const name = shop?.trim() || "shop";
  async function call(id: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await getOrCreateConversation(id);
      await dial({ id, full_name: name }, false);
    } catch {
      Dialog.alert("Couldn’t call this shop", "Please try again later.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        style={[s.button, { flex: 1 }]}
        onPress={() =>
          router.push(
            ("/chat?messageTo=" + encodeURIComponent(seller)) as never,
          )
        }
      >
        <Ionicons name="chatbubble-outline" color={colors.blue} size={18} />
        <Text numberOfLines={1} style={s.label}>
          Message {name}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Call " + name}
        disabled={busy}
        style={s.button}
        onPress={() => void call(seller)}
      >
        <Ionicons name="call-outline" color={colors.blue} size={18} />
        <Text style={s.label}>{busy ? "Calling…" : "Call"}</Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "#e5efff",
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: "JakartaBold",
    color: colors.blue,
  },
});
