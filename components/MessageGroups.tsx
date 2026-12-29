import { usePins } from "./Pins";
import { UsersRound, Pin } from "./StudioIcons";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  AppState,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Alert,
  ActivityIndicator,
  StyleSheet,
  BackHandler,
} from "react-native";
import { Buffer } from "buffer";
import { getRandomBytesAsync } from "expo-crypto";
import { secretbox } from "tweetnacl";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";

type Group = {
  id: string;
  title: string;
  pending: boolean;
  unread?: boolean;
  inviter: string;
  size: number;
};
type Post = {
  seq: number;
  author: string;
  name: string;
  sent: string;
  cipher: string;
  epoch: number;
  body: string;
};
type Member = { id: string; name: string };
type Page = { posts: Post[]; version: number; keys: Record<number, string> };
async function rpc(
  action: string,
  gid?: string,
  val?: string,
  version?: number,
  before_seq?: number,
) {
  const { data, error } = await supabase.rpc("fixora_groups", {
    action,
    gid,
    val,
    version,
    before_seq,
  });
  if (error) throw error;
  return data;
}
function unpack(p: Post, id: string, key: string) {
  try {
    const bytes = Buffer.from(p.cipher, "base64");
    const plain = secretbox.open(
      bytes.subarray(24),
      bytes.subarray(0, 24),
      Buffer.from(key, "base64"),
    );
    if (plain) {
      const [room, user, body] = JSON.parse(Buffer.from(plain).toString());
      if (room === id && user === p.author && typeof body === "string")
        return body;
    }
  } catch {}
  return "Unable to verify this message";
}
function Button({
  title,
  onPress,
  disabled,
  danger,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { opacity: disabled || pressed ? 0.45 : 1 },
      ]}
    >
      <Text
        style={{
          color: danger ? "#b42330" : "#1064ca",
          fontFamily: "JakartaBold",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function MessageGroups({ onClose,active=true }: { onClose?: () => void;active?:boolean }) {
  const uid = useAuth().session?.user.id;
  return uid ? (
    <Groups key={uid} uid={uid} close={onClose} active={active} />
  ) : (
    <Text style={s.note}>Sign in to see groups.</Text>
  );
}
function Groups({ uid, close,active }: { uid: string; close?: () => void;active:boolean }) {
  const [room, setRoom] = useState<Group>();
  const [members, setMembers] = useState(false);
  const back = members
    ? () => setMembers(false)
    : room
      ? () => setRoom(undefined)
      : close;
  useEffect(() => {
    if (!active||!back) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [active,back]);
  return (
    <View style={s.root}>
      <View style={s.row}>
        {back && <Button title={room ? "‹ Back" : "Close"} onPress={back} />}
        <Text numberOfLines={1} style={s.heading}>
          {members ? "Members" : room?.title || "Groups"}
        </Text>
        {room && !members && (
          <Button title="Members" onPress={() => setMembers(true)} />
        )}
      </View>
      <Panel
        key={room?.id || "list"}
        {...{ uid, room, members, setRoom }}
        leave={() => {
          setMembers(false);
          setRoom(undefined);
        }}
      />
    </View>
  );
}
function Panel({
  uid,
  room,
  members,
  setRoom,
  leave,
}: {
  uid: string;
  room?: Group;
  members: boolean;
  setRoom: (g: Group) => void;
  leave: () => void;
}) {
  const pins = usePins(uid, "group");
  const [groups, setGroups] = useState<Group[]>([]);
  const [people, setPeople] = useState<Member[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const newest = useRef<number | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const generation = useRef(0),
    writing = useRef(false),
    reading = useRef(false);
  const key = useRef<{ version: number; secret: string } | null>(null);
  const list = useRef<FlatList<Post>>(null);
  const id = room?.id;
  async function refresh(cursor?: number) {
    const token = ++generation.current;
    reading.current = true;
    try {
      const result = await rpc(
        !id ? "list" : members ? "members" : "read",
        id,
        undefined,
        undefined,
        cursor,
      );
      if (token !== generation.current) return;
      if (!id) setGroups(result);
      else if (members) setPeople(result);
      else {
        const page: Page = result;
        const latest = page.posts[0]?.seq;
        if (
          !cursor &&
          latest &&
          latest !== newest.current &&
          AppState.currentState === "active"
        )
          void rpc("seen", id, undefined, undefined, latest).catch(() => {});
        key.current = {
          version: page.version,
          secret: page.keys[page.version],
        };
        if (
          !cursor &&
          newest.current &&
          newest.current === page.posts[0]?.seq
        ) {
          setError("");
          return;
        }
        const reset =
          !cursor && !page.posts.some((p) => p.seq === newest.current);
        if (!cursor) newest.current = page.posts[0]?.seq;
        const next = page.posts.map((p) => ({
          ...p,
          body: unpack(p, id, page.keys[p.epoch]),
        }));
        setPosts((old) => {
          if (reset) return next;
          const merged = new Map(old.map((p) => [p.seq, p]));
          next.forEach((p) => merged.set(p.seq, p));
          return Array.from(merged.values()).sort((a, b) => b.seq - a.seq);
        });
        if (cursor || reset || next.length < 50) setMore(next.length === 50);
      }
      setError("");
    } catch (e: any) {
      if (token === generation.current) {
        setError(e.message || "Could not refresh");
        if (e.message === "Group unavailable") {
          newest.current = undefined;
          setPosts([]);
          setPeople([]);
          key.current = null;
        }
      }
    } finally {
      if (token === generation.current) {
        reading.current = false;
        setLoading(false);
      }
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (
        AppState.currentState === "active" &&
        !writing.current &&
        !reading.current
      )
        refresh();
    }, 4500);
    return () => {
      clearInterval(timer);
      generation.current++;
    };
  }, [members]);
  async function run(action: string, g = room) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNotice("");
    const token = ++generation.current;
    reading.current = false;
    try {
      let val: string | undefined, version: number | undefined;
      if (action === "send") {
        const current = key.current;
        if (!current) throw Error("Refresh to send");
        version = current.version;
        const nonce = await getRandomBytesAsync(24);
        const bytes = Buffer.from(JSON.stringify([id, uid, draft.trim()]));
        val = Buffer.concat([
          nonce,
          secretbox(bytes, nonce, Buffer.from(current.secret, "base64")),
        ]).toString("base64");
      } else if (action === "invite" || action === "add")
        val = name.trim().replace(/^@/, "");
      else if (action === "create") val = name.trim();
      if (token !== generation.current) return;
      const result = await rpc(action, g?.id, val, version);
      if (token !== generation.current) return;
      if (action === "create")
        return setRoom({
          id: result,
          title: name.trim(),
          pending: false,
          size: 1,
          inviter: "",
        });
      if (action === "join" && g) return setRoom({ ...g, pending: false });
      if (action === "leave") return leave();
      if (action === "add") {
        setName("");
        setNotice("Added @" + val);
      }
      if (action === "invite") {
        setName("");
        setNotice("Invitation sent to @" + val);
      }
      if (action === "send") {
        setDraft("");
        list.current?.scrollToOffset({ offset: 0 });
      }
      await refresh();
    } catch (e: any) {
      setNotice(e.message || "Please try again");
      if (token === generation.current) await refresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const chat = !!room && !members;
  const form = (
    <View style={s.row}>
      <TextInput
        style={s.input}
        editable={!busy}
        value={chat ? draft : name}
        onChangeText={chat ? setDraft : setName}
        maxLength={chat ? 2000 : 80}
        multiline={chat}
        autoCapitalize={members ? "none" : "sentences"}
        placeholderTextColor="#65748a"
        placeholder={
          chat ? "Message" : members ? "Exact @username" : "New group name"
        }
      />
      {members && (
        <Button
          title="Add"
          disabled={busy || !name.trim()}
          onPress={() => run("add")}
        />
      )}
      <Button
        title={chat ? "Send" : members ? "Invite" : "Create"}
        disabled={
          busy || !(chat ? draft : name).trim() || (chat && !key.current)
        }
        onPress={() => run(chat ? "send" : members ? "invite" : "create")}
      />
    </View>
  );
  return (
    <>
      {!chat && form}
      {!!notice && <Text style={s.note}>{notice}</Text>}
      {!!error && (
        <Pressable onPress={() => !busy && refresh()}>
          <Text style={s.note}>{error} · Retry</Text>
        </Pressable>
      )}
      {(busy || loading) && <ActivityIndicator />}
      {!room ? (
        <FlatList
          data={pins.sorted(groups)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !loading && !error ? (
              <Text style={s.note}>
                Create a group, then invite people from Members.
              </Text>
            ) : null
          }
          renderItem={({ item: g }) => (
            <View style={[s.row, { paddingVertical: 12 }]}>
              <View
                style={{
                  width: 46,
                  height: 46,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 18,
                  backgroundColor: "#eaf1ff",
                }}
              >
                <UsersRound size={23} color="#286af9" />
              </View>
              <Pressable
                style={{ flex: 1 }}
                disabled={g.pending || busy}
                onLongPress={() => pins.toggle(g.id)}
                onPress={() => setRoom(g)}
              >
                <Text style={s.title}>
                  {pins.has(g.id) && <Pin size={14} color="#2676ff" />}{" "}
                  {g.title}
                  {g.unread ? "  • New" : ""}
                </Text>
                <Text style={s.meta}>
                  {g.pending
                    ? "Invited by @" + g.inviter
                    : g.size + " / 1,000 members"}
                </Text>
              </Pressable>
              {g.pending ? (
                <>
                  <Button
                    title="Reject"
                    danger
                    disabled={busy}
                    onPress={() => run("reject", g)}
                  />
                  <Button
                    title="Join"
                    disabled={busy}
                    onPress={() => run("join", g)}
                  />
                </>
              ) : (
                <Button
                  title="Open"
                  disabled={busy}
                  onPress={() => setRoom(g)}
                />
              )}
            </View>
          )}
        />
      ) : members ? (
        <>
          <Text style={s.note}>
            {people.length} / 1,000 members · Add mutual followers or invite
            others
          </Text>
          <FlatList
            data={people}
            renderItem={({ item }) => (
              <View style={s.row}>
                <Text style={s.title}>
                  @{item.name}
                  {item.id === uid ? " (you)" : ""}
                </Text>
              </View>
            )}
          />
          <Button
            title="Leave group"
            danger
            disabled={busy}
            onPress={() =>
              Alert.alert(
                "Leave group?",
                "You’ll lose access to this chat. Leaving as the last member deletes it.",
                [
                  { text: "Cancel" },
                  {
                    text: "Leave",
                    style: "destructive",
                    onPress: () => run("leave"),
                  },
                ],
              )
            }
          />
        </>
      ) : (
        <>
          <FlatList
            ref={list}
            inverted
            data={posts}
            keyExtractor={(p) => String(p.seq)}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={
              more && posts.length ? (
                <Button
                  title="Earlier messages"
                  disabled={busy}
                  onPress={() => refresh(posts[posts.length - 1].seq)}
                />
              ) : !posts.length && !loading ? (
                <Text style={s.note}>
                  No messages yet. New members see messages from when they join.
                </Text>
              ) : null
            }
            renderItem={({ item: p }) => {
              const mine = p.author === uid;
              return (
                <View style={[s.bubble, mine && s.mine]}>
                  <Text style={s.meta}>
                    {mine ? "You" : p.name ? "@" + p.name : "Former member"} ·{" "}
                    {new Date(p.sent).toLocaleString()}
                  </Text>
                  <Text selectable style={s.body}>
                    {p.body}
                  </Text>
                </View>
              );
            }}
          />
          {form}
        </>
      )}
    </>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "white" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#dce3ed",
  },
  heading: {
    flex: 1,
    fontSize: 18,
    fontFamily: "JakartaBold",
    color: "#132139",
    padding: 8,
  },
  title: {
    fontSize: 16,
    fontFamily: "JakartaSemi",
    color: "#192b42",
    paddingVertical: 6,
  },
  note: { textAlign: "center", padding: 12, color: "#50627a" },
  meta: { fontFamily: "JakartaSemi", fontSize: 14, color: "#536680" },
  body: { fontFamily: "JakartaSemi", fontSize: 16, color: "#11243c", marginTop: 4 },
  bubble: {
    alignSelf: "flex-start",
    backgroundColor: "#f1f4f8",
    maxWidth: "85%",
    marginHorizontal: 12,
    marginVertical: 4,
    borderRadius: 16,
    padding: 12,
  },
  mine: { alignSelf: "flex-end", backgroundColor: "#dceeff" },
  input: {
    fontFamily: "JakartaSemi",
    flex: 1,
    maxHeight: 112,
    minHeight: 44,
    borderRadius: 20,
    backgroundColor: "#f1f4f8",
    paddingHorizontal: 16,
    color: "#152943",
  },
  button: { paddingHorizontal: 10, minHeight: 44, justifyContent: "center" },
});
