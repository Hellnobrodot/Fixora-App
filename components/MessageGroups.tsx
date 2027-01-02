import {read as localRead,save as localSave} from "../data/device"
import { useLocalSearchParams } from "expo-router";
import { Pin } from "lucide-react-native";
import { usePinChoice, PinnedLine } from "./PinChoice";
import { useGroupLock } from "./GroupLock";
import { group as rpc, GroupRoom, NewGroup } from "./GroupUI";
import { ChatBar, ChatContent } from "./ChatTools";
import { Image } from "./DeviceImage";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";

import { UsersRound } from "./StudioIcons";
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
import {enqueue,queued,listenQueue,discardFailed} from "../data/outbox"
import { secretbox } from "tweetnacl";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";

type Group = {
  id: string;
  photo?: string;
  title: string;
  pending: boolean;
  unread?: boolean;
  inviter: string;
  size: number;
};
type Post = {
  expires?: string;
  seq: number;
  author: string;
  name: string;
  sent: string;
  cipher: string;
  epoch: number;
  body: string;
  localId?:string;failed?:boolean;
};
type Member = { id: string; name: string };
type Page = { posts: Post[]; version: number; keys: Record<number, string> };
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
export function MessageGroups({
  onClose,
  active = true,
}: {
  onClose?: () => void;
  active?: boolean;
}) {
  const uid = useAuth().session?.user.id;
  return uid ? (
    <Groups key={uid} uid={uid} close={onClose} active={active} />
  ) : (
    <Text style={s.note}>Sign in to see groups.</Text>
  );
}
function Groups({
  uid,
  close,
  active,
}: {
  uid: string;
  close?: () => void;
  active: boolean;
}) {
  const [room, setRoom] = useState<Group>();
  const {group:linkedRoom}=useLocalSearchParams<{group?:string}>();
  const opened=useRef("");
  function focusLinked(rows:Group[]) {
    if(!active || !linkedRoom || opened.current===linkedRoom) return;
    opened.current=linkedRoom;
    const item=rows.find(g=>g.id===linkedRoom);
    if(item && !item.pending) setRoom(item);
  }
  useEffect(() => {
    if (!active || room || !close) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [active, room, close]);
  return (
    <View style={s.root}>
      <Panel
        key={room?.id || "list"}
        active={active}
        focusLinked={focusLinked}
        {...{ uid, room, setRoom, close }}
        leave={() => setRoom(undefined)}
      />
    </View>
  );
}
function Panel({
  active,
  focusLinked,
  uid,
  room,
  close,
  setRoom,
  leave,
}: {
  uid: string;
  room?: Group;
  close?: () => void;
  active:boolean;
  focusLinked:(rows:Group[])=>void;
  setRoom: (g: Group) => void;
  leave: () => void;
}) {
  const pins = usePinChoice(uid, "group"),
    msg = usePinChoice(uid, "message:group:" + room?.id);
  const lock = useGroupLock(uid);
  useEffect(() => {
    if (!room || !lock.ids.includes(room.id)) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") leave();
    });
    return () => sub.remove();
  }, [room, lock.ids, leave]);
  const [groups, setGroups] = useState<Group[]>(()=>localRead<Group[]>("group-list")||[]);
  useEffect(()=>{ if (!room && lock.ready && groups.length) focusLinked(groups.filter(g=>lock.open || !lock.ids.includes(g.id))); },[room,groups,lock.ready,lock.open,lock.ids,focusLinked]);
  const [creating, create] = useState(false);
  const [epoch, setEpoch] = useState(()=>room?localRead<number>("group-version:"+room.id)||0:0);
  const [posts, setPosts] = useState<Post[]>(()=>room?localRead<Post[]>("room:"+room.id)||[]:[]);
  const newest = useRef<number | undefined>(undefined);
  const local=useRef(posts);local.current=posts;
  const [more, setMore] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!groups.length&&!posts.length);
  const generation = useRef(0),
    writing = useRef(false),
    reading = useRef(false);

  const list = useRef<FlatList<Post>>(null);
  const id = room?.id;
  const [,invalidate]=useState(0)
  const pending:Post[]=id?queued(uid).filter(m=>m.epoch&&m.conversation_id===id).reverse().map((m,i)=>({localId:m.id,failed:m.failed,author:uid,seq:-1-i,sent:m.created_at,epoch:m.epoch!,body:m.body,cipher:"",name:"You"})):[]
  useEffect(()=>listenQueue(sent=>{
    invalidate(x=>x+1)
    if(sent?.epoch&&sent.conversation_id===id&&sent.sender_id===uid&&!writing.current)void refresh()
  }),[uid,id])
  const lastList=useRef<string|null>(null)
  if(lastList.current===null)lastList.current=JSON.stringify(groups)
  async function refresh(cursor?: number) {
    const token = ++generation.current;
    reading.current = true;
    try {
      const snapshot=new Map(local.current.map(p=>[p.seq,p]));
      const result = id&&!cursor
        ? await supabase.rpc("brelap_group_delta",{room_id:id,cached_seqs:[...snapshot.keys()].slice(0,50)})
          .then(({data,error})=>{if(error)throw error;return data})
        : await rpc(!id?"list":"read",id,undefined,undefined,cursor);
      if (token !== generation.current) return;
      if (!id) {
        const signature=JSON.stringify(result);
        if(signature!==lastList.current){setGroups(result);lastList.current=signature;localSave("group-list",result,uid)}
      }
      else {
        const page: Page = result;
        setEpoch(page.version);if(page.version!==epoch&&localRead("group-version:"+id)!==page.version)localSave("group-version:"+id,page.version,uid)
        setPosts((old) =>
          old.some((x) => x.expires && Date.parse(x.expires) <= Date.now())
            ? old.filter(
                (x) => !x.expires || Date.parse(x.expires) > Date.now(),
              )
            : old,
        );
        const latest = page.posts[0]?.seq;
        if (
          !cursor &&
          latest &&
          latest !== newest.current &&
          AppState.currentState === "active"
        )
          void rpc("seen", id, undefined, undefined, latest).catch(() => {});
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
        const next = page.posts.map((p) => !p.cipher&&snapshot.has(p.seq)?snapshot.get(p.seq)!:({
          ...p,
          body: unpack(p, id, page.keys[p.epoch]),
        }));
        if(!cursor&&next.some((p,i)=>p!==local.current[i])||(!cursor&&next.length!==local.current.length))localSave("room:"+id,next.filter(p=>!p.expires),uid)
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
          setPosts([]);localSave("room:"+id,[],uid)
          leave();
          localSave("group-version:"+id,0,uid)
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
    if(!active)return
    if(AppState.currentState==="active")void refresh();
    const timer = setInterval(() => {
      if (
        AppState.currentState === "active" &&
        !writing.current &&
        !reading.current
      )
        refresh();
    }, 30000);
    const channel=supabase.channel("group-sync-"+uid+"-"+(id||"list")).on("postgres_changes",{event:"*",schema:"public",table:"brelap_group_updates",filter:"member_id=eq."+uid},()=>{if(!writing.current)void refresh()}).subscribe();
    return () => {
      void supabase.removeChannel(channel);
      clearInterval(timer);
      generation.current++;
    };
  }, [id,active]);
  async function run(action: string, g = room, body = "") {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNotice("");
    const token = ++generation.current;
    reading.current = false;
    try {
      if (token !== generation.current) return;
      const result = await rpc(action, g?.id);
      if (token !== generation.current) return;
      if (action === "join" && g && result !== "requested")
        return setRoom({ ...g, pending: false });
      if (result === "requested") setNotice("Request sent to admin");
      await refresh();
      return true;
    } catch (e: any) {
      setNotice(e.message || "Please try again");
      if (token === generation.current) await refresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const status = (
    <>
      {!!notice && <Text style={s.note}>{notice}</Text>}
      {!!error && (
        <Pressable onPress={() => refresh()}>
          <Text style={s.note}>{error} · Retry</Text>
        </Pressable>
      )}
      {loading && <ActivityIndicator />}
    </>
  );
  if (!room)
    return (
      <>
        <View style={[s.row, { minHeight: 56 }]}>
          <Pressable onPress={close} hitSlop={10}>
            <Icon name="arrow-left" size={24} />
          </Pressable>
          {pins.sheet}
          <Text style={{ fontSize: 23, flex: 1, marginLeft: 12 }}>Groups</Text>
          <Pressable onPress={() => create(true)} hitSlop={10}>
            <Icon name="account-multiple-plus" color="#2D7FF9" size={26} />
          </Pressable>
        </View>
        <Pressable
          style={[s.row, { paddingVertical: 14 }]}
          onPress={() => create(true)}
        >
          <View
            style={{
              padding: 10,
              borderRadius: 25,
              backgroundColor: "#2D7FF9",
            }}
          >
            <Icon name="account-multiple-plus" size={23} color="white" />
          </View>
          <Text style={{ fontSize: 18, marginLeft: 12 }}>New group</Text>
        </Pressable>
        {lock.prompt}
        {!!lock.ids.length && !lock.open && (
          <Pressable style={s.row} onPress={() => lock.toggle("")}>
            <Icon name="lock-outline" color="#2D7FF9" size={22} />
            <Text style={s.note}>Locked chats</Text>
          </Pressable>
        )}
        {creating && <NewGroup close={() => create(false)} done={setRoom} />}
        {status}
        <FlatList
          data={
            lock.ready
              ? pins.sorted(
                  groups.filter((g) => lock.open || !lock.ids.includes(g.id)),
                )
              : []
          }
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !loading && !error ? (
              <Text style={s.note}>Tap New group to select members.</Text>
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
                {g.photo ? (
                  <Image
                    source={{ uri: g.photo }}
                    style={{ width: 46, height: 46, borderRadius: 23 }}
                  />
                ) : (
                  <UsersRound size={23} color="#5944c9" />
                )}
              </View>
              <Pressable
                style={{ flex: 1 }}
                disabled={g.pending || busy}
                onLongPress={() => pins.choose(g.id)}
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
      </>
    );
  return (
    <GroupRoom
      lock={lock}
      room={room}
      posts={posts}
      close={leave}
      clear={() => {
        newest.current = undefined;
        setPosts([]);localSave("room:"+room.id,[],uid)
        refresh();
      }}
      refresh={refresh}
    >
      {(intro: any, canSend: boolean, d: any) => (
        <>
          {status}
          {msg.sheet}
          <PinnedLine
            message={posts.find((p) => msg.has(String(p.seq)))}
            onPress={() => {
              const p = posts.find((p) => msg.has(String(p.seq)));
              if (p) msg.choose(String(p.seq));
            }}
          />
          <FlatList
            ref={list}
            inverted={!!posts.length||!!pending.length}
            data={pending.length?[...pending,...posts]:posts}
            keyExtractor={(p) => p.localId||String(p.seq)}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={
              more && posts.length ? (
                <Button
                  title="Earlier messages"
                  disabled={busy}
                  onPress={() => refresh(posts[posts.length - 1].seq)}
                />
              ) : !posts.length && !loading ? (
                intro
              ) : null
            }
            renderItem={({ item: p }) => {
              const mine = p.author === uid;
              return (
                <Pressable
                  onLongPress={() => !p.localId&&msg.choose(String(p.seq))}
                  style={[s.bubble, mine && s.mine]}
                >
                  <Text style={s.meta}>
                    {mine
                      ? "You"
                      : d.people.find((m: any) => m.id === p.author)?.name ||
                        "Former member"}{" "}
                    · {new Date(p.sent).toLocaleString()}{p.localId&&!p.failed?" · Pending":""}
                  </Text>
                  {p.localId&&p.failed&&<Pressable onPress={()=>{try{discardFailed(p.localId!)}catch{setNotice("Could not remove message")}}}><Text style={s.meta}>Not sent · Remove</Text></Pressable>}
                  {d.hidden && p.body.startsWith("fxmedia:") ? (
                    <Text>Media hidden</Text>
                  ) : (
                    <ChatContent
                      body={p.body}
                      mine={mine}
                      thread={"g_" + room.id + "_" + p.epoch}
                    >
                      <Text style={s.body}>{p.body}</Text>
                    </ChatContent>
                  )}
                </Pressable>
              );
            }}
          />
          {epoch > 0 && canSend ? (
            <ChatBar
              thread={"g_" + room.id + "_" + epoch}
              user={uid}
              busy={busy}
              send={async body=>{
                try{
                  await enqueue(uid,room.id,body,epoch)
                  list.current?.scrollToOffset({offset:0})
                  setNotice("")
                  return true
                }catch{setNotice("Could not save message");return false}
              }}
            />
          ) : !!d.admin_id && !canSend ? (
            <Text style={s.note}>Only admins can send messages</Text>
          ) : null}
        </>
      )}
    </GroupRoom>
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
  body: { fontFamily: "Jakarta", fontSize: 16, color: "#11243c", marginTop: 4 },
  bubble: {
    alignSelf: "flex-start",
    backgroundColor: "#fff",
    maxWidth: "85%",
    marginHorizontal: 12,
    marginVertical: 4,
    borderRadius: 16,
    padding: 12,
  },
  mine: { alignSelf: "flex-end", backgroundColor: "#d7fbd2" },
  input: {
    fontFamily: "JakartaSemi",
    flex: 1,
    maxHeight: 112,
    minHeight: 44,
    borderRadius: 20,
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    color: "#152943",
  },
  button: { paddingHorizontal: 10, minHeight: 44, justifyContent: "center" },
});
