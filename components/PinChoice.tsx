import { Modal, View, Text, Pressable, Vibration } from "react-native";
import { Pin, PinOff } from "lucide-react-native";
import { useState } from "react";
import { usePins } from "./Pins";
import { colors } from "../constants/theme";
export function usePinChoice(uid: string, kind: string) {
  const p = usePins(uid, kind),
    [key, set] = useState(""),
    Icon = p.has(key) ? PinOff : Pin;
  return {
    ...p,
    choose: (id: string) => {
      Vibration.vibrate(12);
      set(id);
    },
    sheet: key ? (
      <Modal transparent animationType="fade" onRequestClose={() => set("")}>
        <Pressable
          style={{
            flex: 1,
            backgroundColor: "#0004",
            justifyContent: "flex-end",
            padding: 14,
          }}
          onPress={() => set("")}
        >
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 24,
              padding: 12,
              paddingBottom: 24,
            }}
          >
            <Pressable
              onPress={() => {
                set("");
                p.toggle(key);
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                gap: 15,
                padding: 17,
                borderRadius: 14,
                backgroundColor: pressed ? "#edf4ff" : "white",
              })}
            >
              <Icon size={22} color={colors.blue} />
              <Text style={{ fontFamily: "JakartaSemi", fontSize: 16 }}>
                {p.has(key) ? "Unpin" : "Pin"} {kind.split(":")[0]}
              </Text>
            </Pressable>
            <Pressable onPress={() => set("")}>
              <Text
                style={{
                  padding: 14,
                  textAlign: "center",
                  fontFamily: "JakartaSemi",
                }}
              >
                Cancel
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    ) : null,
  };
}
export function PinnedLine({
  message,
  onPress,
}: {
  message?: any;
  onPress: () => void;
}) {
  if (!message || message.deleted_at) return null;
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: "white",
        padding: 12,
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
      }}
    >
      <Pin color={colors.blue} size={17} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: "Jakarta" }}>
        {/^fx\w+:/.test(message.body) ? "Pinned attachment" : message.body}
      </Text>
    </Pressable>
  );
}
