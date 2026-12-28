import { Dialog as Alert } from "./Dialogs";
import { MessageInfo } from "./MessageInfo";
import { useState } from "react";
import { Text, Pressable, View, Share, DeviceEventEmitter } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Composer } from "./Composer";
import { reportMessage } from "./PurchaseSupport";
import Store from "@react-native-async-storage/async-storage";
export function MessageMenu({
  row,
  user,
  close,
}: {
  row: any;
  user: string;
  close: () => void;
}) {
  const [info, details] = useState(false);
  const sticker =
    /^fxsticker:\d+$/.test(row.body) ||
    row.body.startsWith("fxmedia:sticker:" + row.conversation_id + "/");
  const text = row.body.startsWith("fxmedia:voice:")
    ? "Voice note"
    : sticker
      ? "Sticker"
      : row.body.startsWith("fxmedia:")
        ? "Photo"
        : row.body.startsWith("fxcall:")
          ? "Call"
          : row.body;
  const mine = row.is_mine;
  async function favorite() {
    const builtin = row.body.startsWith("fxsticker:");
    const key = (builtin ? "stickers:" : "custom-stickers:") + user;
    const value = builtin ? Number(row.body.split(":")[1]) : row.body;
    try {
      const entries = JSON.parse((await Store.getItem(key)) || "[]");
      const next = [value, ...entries.filter((v: any) => v !== value)];
      await Store.setItem(key, JSON.stringify(next));
      DeviceEventEmitter.emit("fixora-favourites", [key, next]);
      close();
      setTimeout(
        () =>
          Alert.alert(
            "Added to favourites",
            "Find this sticker under Favourites in your sticker tray.",
          ),
        250,
      );
    } catch {
      Alert.alert("Couldn’t save sticker");
    }
  }
  function action(
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    fn: () => void,
    danger = false,
  ) {
    const color = danger ? "#bc2242" : "#182231";
    return (
      <Pressable
        onPress={fn}
        style={{
          flexDirection: "row",
          gap: 15,
          alignItems: "center",
          paddingVertical: 15,
        }}
      >
        <Ionicons name={icon} size={21} color={color} />
        <Text style={{ color, fontSize: 16, fontWeight: "500" }}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <>
      <BlurView
        intensity={15}
        pointerEvents="none"
        style={{ position: "absolute", inset: 0, zIndex: 2 }}
      />
      <Composer fit close={close}>
        <View
          style={{
            borderLeftWidth: 3,
            borderColor: "#3478ea",
            paddingHorizontal: 12,
            marginVertical: 10,
          }}
        >
          <Text style={{ fontWeight: "700", fontSize: 14, color: "#286bd9" }}>
            {mine ? "You" : "Received"}
          </Text>
          <Text numberOfLines={2}>{text}</Text>
        </View>
        {!info && (
          <>
            {action("arrow-undo-outline", "Reply", () => {
              close();
              DeviceEventEmitter.emit("fixora-quote", [
                row.conversation_id,
                text,
              ]);
            })}
            {sticker && action("star-outline", "Add to favourites", favorite)}
            {!row.body.startsWith("fx") &&
              action("share-outline", "Share text", () => {
                close();
                void Share.share({ message: text }).catch(() => {});
              })}
          </>
        )}
        {info ? (
          <MessageInfo id={row.id} mine={mine} />
        ) : (
          action("information-circle-outline", "Info", () => details(true))
        )}
        {!info &&
          !mine &&
          action(
            "flag-outline",
            "Report message",
            () => {
              close();
              setTimeout(() => reportMessage(row.id), 300);
            },
            true,
          )}
        {action("close-outline", info ? "Done" : "Cancel", close)}
      </Composer>
    </>
  );
}
