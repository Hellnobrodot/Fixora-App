import { Pin } from "lucide-react-native";
import { useCanEdit } from "../data/useCanEdit";
import { encodeBody } from "../data/chat";
import { supabase } from "../supabase";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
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
  pin,
  pinned,
  onChange,
  row,
  user,
  close,
}: {
  pin: () => void;
  pinned: boolean;
  onChange: (updated: any | null) => void;
  row: any;
  user: string;
  close: () => void;
}) {
  const [info, details] = useState(false);
  const sticker =
    /^fxsticker:\d+$/.test(row.body) ||
    row.body.startsWith("fxmedia:sticker:" + row.conversation_id + "/");
  const text = row.body.startsWith("fxreply:")?row.body.split("\n").slice(1).join("\n"):row.body.startsWith("fxmedia:voice:")
    ? "Voice note"
    : sticker
      ? "Sticker"
      : row.body.startsWith("fxmedia:")
        ? "Photo"
        : row.body.startsWith("fxcall:")
          ? "Call"
          : row.body;
  const mine = row.is_mine;
  const [editing, edit] = useState(false),
    [draft, type] = useState(text),
    [busy, lock] = useState(false);
  const timely = useCanEdit(row.created_at);
  const editable =
    mine &&
    timely &&
    !row.deleted_at &&
    !/^fx(media|call|sticker|story|reply):|^🔒/.test(row.body);
  async function change(mode: "hide" | "remove" | "edit") {
    if (busy) return;
    lock(true);
    try {
      if (mode === "hide") {
        const { error } = await supabase
          .from("hidden_messages")
          .insert({ message_id: row.id });
        if (error) throw error;
        onChange(null);
      } else {
        const body = draft.trim();
        if (mode === "edit" && (!editable || !body || /^fx\w+:/.test(body)))
          throw Error(
            "Choose a valid text message within one hour of sending.",
          );
        const patch =
          mode === "remove"
            ? { deleted_at: new Date().toISOString() }
            : { body: await encodeBody(row.conversation_id, user, body) };
        const { data, error } = await supabase
          .from("messages")
          .update(patch)
          .eq("id", row.id)
          .select("*")
          .single();
        if (error) throw error;
        onChange({
          ...data,
          envelope: data.body,
          is_mine: true,
          body: mode === "edit" ? body : data.body,
        });
      }
      close();
    } catch (e: any) {
      Alert.alert("Couldn’t change message", e.message);
    } finally {
      lock(false);
    }
  }
  function confirm(all: boolean) {
    Alert.alert(
      all ? "Delete for everyone?" : "Delete for me?",
      all
        ? "Everyone will see a deletion notice."
        : "This message will disappear only for you.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void change(all ? "remove" : "hide"),
        },
      ],
    );
  }
  if (editing && editable)
    return (
      <Composer fit close={close}>
        <BottomSheetTextInput
          autoFocus
          multiline
          value={draft}
          onChangeText={type}
          style={{
            padding: 16,
            fontSize: 16,
            backgroundColor: "#f3f5fa",
            borderRadius: 16,
            maxHeight: 180,
          }}
        />
        {action(
          "checkmark",
          busy ? "Saving…" : "Save changes",
          () => void change("edit"),
        )}
        {action("close", "Cancel", close)}
      </Composer>
    );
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
        {icon === "pin" ? (
          <Pin size={21} color={color} />
        ) : (
          <Ionicons name={icon} size={21} color={color} />
        )}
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
        {!info &&
          editable &&
          action("pencil-outline", "Edit message", () => edit(true))}
        {!info &&
          action("trash-outline", "Delete for me", () => confirm(false), true)}
        {!info &&
          mine &&
          !row.deleted_at &&
          action("trash", "Delete for everyone", () => confirm(true), true)}
        {!info && !row.deleted_at && (
          <>
            {action("arrow-undo-outline", "Reply", () => {
              close();
              DeviceEventEmitter.emit("fixora-quote", [
                row.conversation_id,
                text,row.id,
              ]);
            })}
            {action("pin", pinned ? "Unpin" : "Pin", () => {
              close();
              pin();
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
