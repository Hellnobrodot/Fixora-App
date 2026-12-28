import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Modal,
  TextInput,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RTCView } from "react-native-webrtc";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "./DeviceImage";
import { identitySource } from "./identity";
import { supabase } from "../supabase";

export type Person = {
  id: string;
  full_name?: string;
  username?: string;
  avatar_url?: string;
};
export type Link = {
  link: string;
  person: Person;
  initiator: boolean;
  ringing: boolean;
};
export type Remote = {
  person: Person;
  url?: string;
  status: string;
  muted: boolean;
  camera: boolean;
  reaction?: string;
};
export const display = (p: Person) =>
  p.full_name || p.username || "Fixora member";

function Face({ person }: { person: Person }) {
  return person.avatar_url ? (
    <Image
      source={identitySource(person.avatar_url)}
      resizeMode="contain"
      style={s.face}
    />
  ) : (
    <Text style={s.initial}>{display(person)[0].toUpperCase()}</Text>
  );
}

function Contacts({
  exclude,
  room,
  close,
  refresh,
}: {
  exclude: string[];
  room: string;
  close: () => void;
  refresh: () => void;
}) {
  const [people, set] = useState<Person[]>(),
    [query, search] = useState(""),
    [busy, wait] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    let open = true;
    void supabase.rpc("fixora_contacts").then(({ data, error }) => {
      if (open) {
        set(data || []);
        if (error) fail("Couldn’t load contacts.");
      }
    });
    return () => {
      open = false;
    };
  }, []);
  async function invite(peer: string) {
    wait(peer);
    const { error } = await supabase.rpc("fixora_invite", { room, peer });
    wait("");
    if (error) fail(error.message);
    else {
      refresh();
      close();
    }
  }
  const matches = people?.filter(
    (p) =>
      !exclude.includes(p.id) &&
      [p.full_name, p.username]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={s.scrim}>
        <View style={s.sheet}>
          <View style={s.row}>
            <Text style={[s.title, { flex: 1 }]}>Add from chats</Text>
            <Pressable accessibilityLabel="Close" onPress={close}>
              <Ionicons name="close" size={28} color="white" />
            </Pressable>
          </View>
          <TextInput
            placeholder="Search name or username"
            placeholderTextColor="#b5b4c8"
            value={query}
            onChangeText={search}
            style={[
              s.caption,
              { padding: 14, backgroundColor: "#363544", borderRadius: 16 },
            ]}
          />
          <Text style={s.caption}>
            {error ||
              (!matches
                ? "Loading…"
                : matches.length
                  ? "Everyone will hear or see the guest when they answer."
                  : "No matching direct chats")}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {matches?.map((p) => (
              <Pressable
                key={p.id}
                disabled={!!busy}
                onPress={() => invite(p.id)}
                style={[s.row, { paddingVertical: 10 }]}
              >
                <View style={s.small}>
                  <Face person={p} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{display(p)}</Text>
                  {!!p.username && <Text style={s.caption}>@{p.username}</Text>}
                </View>
                <Text style={{ color: "#95beff" }}>
                  {busy === p.id ? "Calling…" : "Invite"}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

type Props = {
  me: Person;
  mine: string;
  local?: string;
  front: boolean;
  muted: boolean;
  remotes: Remote[];
  peer: Person;
  video: boolean;
  duration: string;
  room: string;
  ringing: Person[];
  canInvite: boolean;
  refresh: () => void;
  toggle: () => void;
};
export function GroupStage({
  me,
  mine,
  local,
  front,
  muted,
  remotes,
  peer,
  video,
  duration,
  room,
  ringing,
  canInvite,
  refresh,
  toggle,
}: Props) {
  const [open, set] = useState(false);
  const safe = useSafeAreaInsets();
  const group = remotes.length > 1;
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const columns = wide && remotes.length >= 4 ? 3 : 2;
  const rows = Math.ceil((remotes.length + 1) / columns);
  const cellWidth = 100 / columns - 1.5;
  const cellHeight = 100 / rows - 1.5;
  const self: Remote = {
    person: me,
    url: local,
    camera: !!local,
    muted,
    status: "",
    reaction: mine,
  };
  const showSelf = group || !!local;
  const others: Remote[] = remotes.length
    ? remotes
    : [{ person: peer, muted: false, camera: false, status: duration }];
  const tiles = showSelf ? [...others, self] : others;
  const excluded = [
    ...remotes.map((r) => r.person.id),
    ...ringing.map((p) => p.id),
    me.id,
  ];
  return (
    <>
      <View
        style={
          group
            ? [s.grid, { top: safe.top + 90, bottom: safe.bottom + 130 }]
            : StyleSheet.absoluteFill
        }
      >
        {tiles.map((t) => {
          const own = t.person.id === me.id;
          const pip = own && !group;
          return (
            <View
              key={t.person.id}
              style={[
                s.tile,
                group
                  ? [
                      s.cell,
                      {
                        width: `${cellWidth}%` as const,
                        height: `${cellHeight}%` as const,
                      },
                    ]
                  : pip
                    ? [s.pip, { top: safe.top + 90 }]
                    : StyleSheet.absoluteFill,
              ]}
            >
              {t.camera && t.url ? (
                <RTCView
                  style={StyleSheet.absoluteFill}
                  mirror={own && front}
                  streamURL={t.url}
                  objectFit="cover"
                  zOrder={pip ? 1 : 0}
                />
              ) : (
                <Face person={t.person} />
              )}
              {(group || t.muted) && (
                <View
                  style={[
                    s.badge,
                    !group && !pip && { bottom: safe.bottom + 130 },
                  ]}
                >
                  <Ionicons
                    name={t.muted ? "mic-off" : "mic"}
                    size={14}
                    color="white"
                  />
                  <Text
                    numberOfLines={1}
                    style={[s.caption, { flexShrink: 1 }]}
                  >
                    {own ? "You" : t.status || display(t.person)}
                  </Text>
                </View>
              )}
              {!!t.reaction && <Text style={s.emoji}>{t.reaction}</Text>}
            </View>
          );
        })}
      </View>
      <View style={[s.top, { top: safe.top + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={s.title}>
            {group ? (video ? "Group video" : "Group voice") : display(peer)}
          </Text>
          <Text numberOfLines={1} style={s.caption}>
            {group ? tiles.length + " participants · " : ""}
            {duration}
          </Text>
        </View>
        <Pressable
          style={s.button}
          accessibilityLabel="Reactions"
          onPress={toggle}
        >
          <Ionicons name="happy-outline" size={24} color="white" />
        </Pressable>
        {canInvite && excluded.length < 6 && (
          <Pressable
            style={s.button}
            accessibilityLabel="Add guest"
            onPress={() => set(true)}
          >
            <Ionicons name="person-add-outline" size={22} color="white" />
          </Pressable>
        )}
      </View>
      {!!ringing.length && (
        <Text style={[s.notice, { bottom: safe.bottom + 115 }]}>
          Calling {ringing.map(display).join(", ")}…
        </Text>
      )}
      {!showSelf && !!mine && (
        <Text style={[s.notice, { bottom: safe.bottom + 120, fontSize: 28 }]}>
          You {mine}
        </Text>
      )}
      {open && (
        <Contacts
          room={room}
          exclude={excluded}
          refresh={refresh}
          close={() => set(false)}
        />
      )}
    </>
  );
}
const s = StyleSheet.create({
  grid: {
    position: "absolute",
    left: 10,
    right: 10,
    flexWrap: "wrap",
    flexDirection: "row",
    justifyContent: "space-around",
    alignContent: "space-around",
  },
  tile: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#211f34",
    overflow: "hidden",
  },
  cell: { borderRadius: 22 },
  pip: {
    position: "absolute",
    right: 16,
    width: "27%",
    maxWidth: 126,
    aspectRatio: 0.72,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ffffffaa",
  },
  face: {
    width: "72%",
    maxHeight: "72%",
    aspectRatio: 1,
    maxWidth: 270,
    borderRadius: 140,
  },
  initial: { color: "white", fontSize: 36, fontWeight: "700" },
  emoji: {
    position: "absolute",
    fontSize: 36,
    top: "34%",
    alignSelf: "center",
  },
  badge: {
    position: "absolute",
    left: 8,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "91%",
    backgroundColor: "#111125aa",
    padding: 7,
    borderRadius: 16,
  },
  top: {
    position: "absolute",
    left: 14,
    right: 14,
    padding: 10,
    borderRadius: 24,
    backgroundColor: "#100f20be",
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  title: { color: "white", fontFamily: "JakartaBold", fontSize: 17 },
  caption: { color: "#e1e3f5", fontSize: 13, fontFamily: "JakartaSemi" },
  button: {
    backgroundColor: "#ffffff20",
    borderRadius: 24,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: {
    position: "absolute",
    alignSelf: "center",
    color: "white",
    backgroundColor: "#28263aea",
    padding: 8,
    borderRadius: 14,
  },
  scrim: { flex: 1, backgroundColor: "#0007", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#191829",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    gap: 16,
    height: "70%",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  small: {
    height: 48,
    width: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
