import {read as localRead,save as localSave} from "../data/device"
import Storage from "@react-native-async-storage/async-storage";
import { CreateStory } from "./CreateStory";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Alert,
  Modal,
  Share,
  StyleSheet,
  ActivityIndicator,
  Keyboard,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import { Pressable } from "./TouchFeedback";
import { Image } from "./DeviceImage";
import * as Picker from "expo-image-picker";
import {
  listMessageRecipients,
  uploadMediaFromUri,
  getPublicMediaUrl,
} from "../data/fixoraRepository";
import { supabase } from "../supabase";
import QRCode from "react-native-qrcode-svg";
import { useDial } from "./Calls";
import { usePins } from "./Pins";
import { ChatWallpaper } from "./ChatWallpaper";
import { ChatDock } from "./ChatDock";
import { useSwipe, OrderPager } from "./OrderKit";
import { Animated } from "react-native";
import { useAuth } from "../data/AuthContext";

export async function group(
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
const groupBlue = "#2D7FF9",
  gray = "#60686b",
  line = "#ededed",
  red = "#bf0c3d";
const row = { flexDirection: "row", alignItems: "center" } as const;
const center = { justifyContent: "center", alignItems: "center" } as const;
const text = { fontSize: 18, color: "#141619" } as const;
const sub = { color: gray, fontSize: 15, lineHeight: 21 };
const border = {
  borderBottomWidth: StyleSheet.hairlineWidth,
  borderColor: line,
};
type Glyph = React.ComponentProps<typeof Icon>["name"];
function ico(name: Glyph, color = "#121619", size = 23) {
  return <Icon {...{ name, color, size }} />;
}
function btn(name: Glyph, label: string, press: () => void, color?: string) {
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={press}
      style={{ ...center, width: 44, height: 48 }}
    >
      {ico(name, color)}
    </Pressable>
  );
}
function Avatar({
  uri,
  size = 46,
  person = false,
}: {
  uri?: string;
  size?: number;
  person?: boolean;
}) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={{ uri }} style={style} />
  ) : (
    <View style={{ ...style, ...center, backgroundColor: "#e8e2ff" }}>
      {ico(person ? "account" : "account-multiple", "#5944c9", size * 0.53)}
    </View>
  );
}
function Bar({
  title,
  back,
  subtitle,
  children,
}: {
  title: string;
  back: () => void;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <View
      style={{
        ...row,
        ...border,
        paddingHorizontal: 4,
        minHeight: 60,
        backgroundColor: "white",
      }}
    >
      {btn("arrow-left", "Back", back)}
      <View style={{ flex: 1, marginLeft: 7 }}>
        <Text
          numberOfLines={1}
          style={{ ...text, fontSize: subtitle ? 18 : 23 }}
        >
          {title}
        </Text>
        {subtitle && <Text numberOfLines={1}>{subtitle}</Text>}
      </View>
      {children}
    </View>
  );
}
function Item({
  title,
  info,
  icon,
  press,
  danger,
  tail,
}: {
  title: string;
  info?: string;
  icon?: Glyph;
  press: () => void;
  danger?: boolean;
  tail?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={press}
      style={{
        ...row,
        paddingHorizontal: 18,
        minHeight: info ? 72 : 60,
        paddingVertical: 10,
        gap: 22,
      }}
    >
      {icon && (
        <View style={{ width: 36, ...center }}>
          {ico(icon, danger ? red : gray)}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={{ ...text, color: danger ? red : text.color }}>
          {title}
        </Text>
        {!!info && <Text style={sub}>{info}</Text>}
      </View>
      {tail}
    </Pressable>
  );
}
const permissions = [
  ["add_all", "Add new members", "account-plus-outline"],
  ["share_all", "Share group invite", "link-variant"],
  ["approval", "Require admin approval", "account-clock-outline"],
  ["send_all", "Send new messages", "message-text-outline"],
  ["edit_all", "Edit group settings", "pencil-outline"],
] as const;
const defaults = {
  add_all: true,
  share_all: false,
  approval: false,
  send_all: true,
  edit_all: true,
  days: 0,
};
const timer = (n: number) => (n === 1 ? "24 hours" : n ? n + " days" : "Off");
function Options({ screen, set, data, save, back }: any) {
  const title =
    permissions.find((x) => x[0] === screen)?.[1] || "Disappearing messages";
  const isTime = screen === "days";
  const [more, expand] = useState(false);
  if (screen === "permissions")
    return (
      <>
        <Bar
          title="Group permissions"
          subtitle={data.name || data.title || "Group 1"}
          back={back}
        />
        <ScrollView style={{ backgroundColor: "white" }}>
          {permissions.map(([key, label, icon], i) => (
            <View key={key}>
              {[0, 3, 4].includes(i) && (
                <Text
                  style={{
                    ...sub,
                    fontWeight: "500",
                    marginLeft: 26,
                    marginTop: 22,
                    marginBottom: 4,
                  }}
                >
                  {i === 0
                    ? "Joining the group"
                    : i === 3
                      ? "Messaging"
                      : "Managing the group"}
                </Text>
              )}
              <Item
                title={label}
                icon={icon}
                info={
                  key === "approval"
                    ? data[key]
                      ? "On"
                      : "Off"
                    : data[key]
                      ? "Everyone"
                      : "Only admins"
                }
                press={() => set(key)}
              />
            </View>
          ))}
        </ScrollView>
      </>
    );
  const on = data[screen];
  return (
    <>
      <Bar title={title} back={() => (isTime ? back() : set("permissions"))} />
      <ScrollView style={{ backgroundColor: "white", padding: 25 }}>
        {screen === "approval" ? (
          <View
            style={{
              ...row,
              alignItems: "flex-start",
              gap: 12,
              paddingLeft: 9,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={text}>Require admin approval</Text>
              <Text style={{ ...sub, marginTop: 5 }}>
                Admins must approve anyone who wants to join this group.{" "}
                <Text
                  onPress={() => expand(!more)}
                  style={{ color: groupBlue, fontWeight: "700" }}
                >
                  Learn more
                </Text>
              </Text>
              {more && (
                <Text style={sub}>
                  Requests from invite links and invitations by non-admins
                  appear in Members. Admin invitations are already approved.
                </Text>
              )}
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: on }}
              onPress={() => save({ approval: !on })}
              style={{
                ...row,
                justifyContent: on ? "flex-end" : "flex-start",
                width: 56,
                height: 34,
                padding: 3,
                borderRadius: 18,
                borderWidth: 2,
                borderColor: on ? groupBlue : "#969e9f",
                backgroundColor: on ? groupBlue : "#f3f3f3",
              }}
            >
              <View
                style={{
                  ...center,
                  width: 24,
                  height: 24,
                  borderRadius: 13,
                  backgroundColor: on ? "white" : "#969e9f",
                }}
              >
                {ico(on ? "check" : "minus", on ? groupBlue : "white", 16)}
              </View>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={{ ...sub, fontWeight: "500", marginBottom: 8 }}>
              {isTime ? "Message timer" : "Who can " + title.toLowerCase()}
            </Text>
            {(isTime ? [1, 7, 90, 0] : [true, false]).map((v) => (
              <Pressable
                key={String(v)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on === v }}
                onPress={() => save({ [screen]: v })}
                style={{ ...row, height: 52, gap: 30, paddingLeft: 14 }}
              >
                {ico(
                  on === v ? "radiobox-marked" : "radiobox-blank",
                  on === v ? groupBlue : gray,
                  25,
                )}
                <Text style={text}>
                  {typeof v === "number"
                    ? timer(v)
                    : v
                      ? "Everyone"
                      : "Only admins"}
                </Text>
              </Pressable>
            ))}
            {isTime && (
              <Text style={sub}>
                New messages disappear after the selected time. Members can
                still save copies.
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}
async function photo(camera: boolean) {
  const opts = {
    allowsEditing: true,
    quality: 0.78,
    aspect: [1, 1] as [number, number],
  };
  if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
    throw Error("Allow camera access to take a photo.");
  const result = await (camera
    ? Picker.launchCameraAsync(opts)
    : Picker.launchImageLibraryAsync(opts));
  if (result.canceled) return;
  const a = result.assets[0];
  const file = await uploadMediaFromUri(
    "avatars",
    "group-" + Date.now() + "." + (a.mimeType?.split("/")[1] || "jpg"),
    a.uri,
    a.mimeType || "image/jpeg",
  );
  return getPublicMediaUrl("avatars", file.path);
}
function choosePhoto(save: (uri: string) => void, wait: (b: boolean) => void) {
  const pick = async (camera: boolean) => {
    wait(true);
    try {
      const uri = await photo(camera);
      if (uri) save(uri);
    } catch (e: any) {
      Alert.alert("Could not set photo", e.message);
    } finally {
      wait(false);
    }
  };
  Alert.alert("Group photo", undefined, [
    { text: "Camera", onPress: () => pick(true) },
    { text: "Gallery", onPress: () => pick(false) },
    { text: "Cancel", style: "cancel" },
  ]);
}
export function NewGroup({ close, done, initial = [], existing }: any) {
  const [screen, set] = useState("pick"),
    [search, query] = useState(""),
    [results, found] = useState<any[]>([]),
    [members, select] = useState<any[]>(initial),
    [data, update] = useState({
      ...defaults,
      name: "",
      photo: undefined as string | undefined,
    }),
    [busy, wait] = useState(false),
    [emoji, smile] = useState(false),
    [error, note] = useState("");
  const back = () => {
    if (busy) return;
    Keyboard.dismiss();
    if (screen === "pick") close();
    else
      set(
        screen === "setup"
          ? "pick"
          : ["days", "permissions"].includes(screen)
            ? "setup"
            : "permissions",
      );
  };
  useEffect(() => {
    let alive = true;
    const t = setTimeout(
      () =>
        listMessageRecipients(search)
          .then((rows) => {
            if (alive) found(rows);
          })
          .catch(() => {
            if (alive) note("Could not load contacts");
          }),
      180,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [search]);
  function toggle(p: any) {
    select((old) =>
      old.some((x) => x.id === p.id)
        ? old.filter((x) => x.id !== p.id)
        : [...old, p],
    );
  }
  async function next() {
    if (busy) return;
    Keyboard.dismiss();
    if (screen === "pick" && !existing) return set("setup");
    wait(true);
    try {
      if (existing) {
        await group("select_member", existing.id, members[0].id);
        done();
        return;
      }
      const id = await group(
        "setup",
        undefined,
        JSON.stringify({ ...data, people: members.map((x) => x.id) }),
      );
      done({
        id,
        title: data.name.trim() || "Group 1",
        size: 1,
        pending: false,
        inviter: "",
      });
    } catch (e: any) {
      Alert.alert("Could not save group", e.message);
    } finally {
      wait(false);
    }
  }
  const faces = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
      {members.map((p) => (
        <Pressable
          key={p.id}
          accessibilityLabel={"Remove " + p.username}
          onPress={() => toggle(p)}
          style={{ width: "25%", alignItems: "center", gap: 4 }}
        >
          <Avatar uri={p.avatar_url} person size={56} />
          <Text
            style={{ ...sub, fontSize: 14, maxWidth: "86%" }}
            numberOfLines={1}
          >
            {p.full_name || p.name || p.username}
          </Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Modal visible animationType="slide" onRequestClose={back}>
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{ flex: 1, backgroundColor: "white" }}
      >
        <ChatDock>
          {screen === "pick" || screen === "setup" ? (
            <>
              <Bar
                back={back}
                title={existing ? "Add members" : "New group"}
                subtitle={screen === "pick" ? "Select members" : undefined}
              />
              {screen === "pick" ? (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: 112 }}
                >
                  <TextInput
                    value={search}
                    onChangeText={query}
                    style={{
                      ...text,
                      backgroundColor: "#f4f5f6",
                      borderRadius: 22,
                      paddingHorizontal: 18,
                      margin: 14,
                      height: 44,
                    }}
                    placeholder="Search name or username"
                  />
                  {faces}
                  {!!error && <Text style={sub}>{error}</Text>}
                  {results
                    .filter(
                      (p) =>
                        p.username &&
                        !existing?.people?.some((x: any) => x.id === p.id),
                    )
                    .map((p) => (
                      <Pressable
                        key={p.id}
                        onPress={() => (existing ? select([p]) : toggle(p))}
                        style={{ ...row, gap: 16, padding: 13 }}
                      >
                        <Avatar uri={p.avatar_url} person />
                        <View style={{ flex: 1 }}>
                          <Text style={text}>{p.full_name || p.username}</Text>
                          <Text style={sub}>@{p.username}</Text>
                        </View>
                        {ico(
                          members.some((x) => x.id === p.id)
                            ? "check-circle"
                            : "checkbox-blank-circle-outline",
                          groupBlue,
                        )}
                      </Pressable>
                    ))}
                </ScrollView>
              ) : (
                <ScrollView
                  style={{ backgroundColor: "#f6f5f4" }}
                  contentContainerStyle={{ paddingBottom: 118 }}
                  keyboardShouldPersistTaps="handled"
                >
                  <View
                    style={{
                      ...row,
                      paddingVertical: 10,
                      paddingLeft: 18,
                      paddingRight: 5,
                      gap: 14,
                      backgroundColor: "white",
                      ...border,
                    }}
                  >
                    <Pressable
                      accessibilityLabel="Choose group photo"
                      onPress={() =>
                        choosePhoto(
                          (uri) => update({ ...data, photo: uri }),
                          wait,
                        )
                      }
                    >
                      {data.photo ? (
                        <Avatar uri={data.photo} size={50} />
                      ) : (
                        <View
                          style={{
                            ...center,
                            width: 50,
                            height: 50,
                            borderRadius: 25,
                            backgroundColor: "#b3b9be",
                          }}
                        >
                          {ico("camera-plus-outline", "white")}
                        </View>
                      )}
                    </Pressable>
                    <TextInput
                      autoFocus
                      placeholder="Group name (optional)"
                      maxLength={80}
                      placeholderTextColor={gray}
                      value={data.name}
                      onChangeText={(name) => update({ ...data, name })}
                      style={{
                        flex: 1,
                        fontSize: 17,
                        height: 59,
                        paddingHorizontal: 14,
                        color: "#171919",
                        borderRadius: 10,
                        borderWidth: 2,
                        borderColor: groupBlue,
                      }}
                    />
                    {btn(
                      "emoticon-happy-outline",
                      "Emoji",
                      () => smile(!emoji),
                      "#92999b",
                    )}
                  </View>
                  {emoji && (
                    <View style={{ ...row, flexWrap: "wrap" }}>
                      {Array.from("😀😂🥰😍🔥💚🚀🔧📱💻🎮🎉✨👍").map((e) => (
                        <Text
                          key={e}
                          style={{ padding: 9, fontSize: 24 }}
                          onPress={() =>
                            update({
                              ...data,
                              name: (data.name + e).slice(0, 80),
                            })
                          }
                        >
                          {e}
                        </Text>
                      ))}
                    </View>
                  )}
                  <View
                    style={{
                      marginTop: 9,
                      backgroundColor: "white",
                      ...border,
                    }}
                  >
                    <Item
                      title="Disappearing messages"
                      info={timer(data.days)}
                      tail={ico("timer-sand", gray)}
                      press={() => set("days")}
                    />
                    <Item
                      title="Group permissions"
                      tail={ico("cog-outline", gray)}
                      press={() => set("permissions")}
                    />
                  </View>
                  <Text style={{ ...sub, padding: 17 }}>
                    Members: {members.length}
                  </Text>
                  {faces}
                </ScrollView>
              )}
              <Pressable
                accessibilityLabel={
                  screen === "pick" && !existing ? "Next" : "Confirm"
                }
                disabled={busy || (!!existing && !members.length)}
                onPress={next}
                style={{
                  ...center,
                  position: "absolute",
                  right: 17,
                  bottom: 32,
                  width: 60,
                  height: 60,
                  borderRadius: 18,
                  backgroundColor: groupBlue,
                  elevation: 4,
                }}
              >
                {busy ? (
                  <ActivityIndicator color="white" />
                ) : (
                  ico(
                    screen === "pick" && !existing ? "arrow-right" : "check",
                    "white",
                    20,
                  )
                )}
              </Pressable>
            </>
          ) : (
            <Options
              {...{ screen, set, data }}
              save={(obj: any) => update({ ...data, ...obj })}
              back={() => set("setup")}
            />
          )}
        </ChatDock>
      </SafeAreaView>
    </Modal>
  );
}
export function GroupRoom({
  lock,
  room,
  close,
  children,
  clear,
  posts,
  refresh,
}: any) {
  const uid = useAuth().session!.user.id,
    pins = usePins(uid, "group-favourite"),
    dial = useDial();
  const [d, load] = useState<any>(()=>localRead("room-info:"+room.id)||{ ...room, people: [] }),
    [screen, set] = useState("chat"),
    [tab, pick] = useState("Members"),
    [value, type] = useState(""),
    [qr, code] = useState(""),
    [busy, wait] = useState(false),
    [small, shrink] = useState(false),
    [story, postStory] = useState(false);
  const pager = useSwipe(["Members", "Settings"], tab, pick);
  const id = room.id,
    admin = d.admin_id === uid,
    edit = admin || d.edit_all,
    add = admin || d.add_all,
    link = admin || d.share_all;
  const people: any[] = d.people,
    me = people.find((p) => p.id === uid),
    others = people.filter((p) => p.id !== uid);
  const names = others.map((p) => p.name).join(", "),
    total = people.length || room.size;
  const count = total + (total === 1 ? " member" : " members");
  const info = () => set("info");
  const previousInfo=useRef(JSON.stringify(d))
  const details = async () => {
    const info=await group("details",id)
    load(info)
    if(JSON.stringify(info)!==previousInfo.current){
      previousInfo.current=JSON.stringify(info)
      localSave("room-info:"+id,info,uid)
    }
  }
  useEffect(() => {
    details().catch((e)=>{
      if(/network request failed|failed to fetch|load failed|timeout/i.test(e?.message||""))return
      localSave("room-info:"+id,null,uid)
      localSave("room:"+id,[],uid)
      close()
    });
    const timer = setInterval(() => details().catch(() => {}), 20000);
    return () => clearInterval(timer);
  }, [id]);
  const back = () => {
    Keyboard.dismiss();
    if (screen === "chat") close();
    else if (screen === "info" || screen === "Search" || screen === "Call")
      set("chat");
    else if (permissions.some((p) => p[0] === screen)) set("permissions");
    else info();
  };
  async function act(action: string, val?: string) {
    if (busy) return;
    wait(true);
    try {
      const r = await group(action, id, val);
      if (action === "leave"){
        localSave("room:"+id,[],uid);localSave("room-info:"+id,null,uid)
        localSave("group-list",(localRead<any[]>("group-list")||[]).filter(g=>g.id!==id),uid)
        return close()
      }
      if (action === "link") {
        code(
          (Platform.OS === "android" ? "fixora-standalone" : "fixora") +
            "://group-invite?token=" +
            r,
        );
        set("QR");
        return;
      }
      if (action === "clear") {
        clear();
        set("chat");
        return;
      }
      if (action === "report") Alert.alert("Report submitted");
      await details();
      if (
        ["tag", "report", "settings"].includes(action) &&
        !["permissions", "days", ...permissions.map((p) => p[0])].includes(
          screen,
        )
      )
        info();
    } catch (e: any) {
      Alert.alert("Group", e.message);
    } finally {
      wait(false);
    }
  }
  const save = (fields: any) => act("settings", JSON.stringify(fields));
  function go(name: string, v = "") {
    type(v);
    set(name);
  }
  function invite() {
    act("link");
  }
  function changePhoto() {
    if (edit) choosePhoto((photo) => save({ photo }), wait);
  }
  const face = (size: number) => (
    <Pressable disabled={!edit} onPress={changePhoto}>
      <Avatar uri={d.photo} size={size} />
      {edit && size === 68 && (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            borderRadius: 16,
            backgroundColor: groupBlue,
            padding: 4,
          }}
        >
          {ico("camera", "white", 15)}
        </View>
      )}
    </Pressable>
  );
  const description = (
    <Pressable
      disabled={!edit}
      onPress={() => go("Description", d.description)}
    >
      <Text style={{ color: groupBlue, fontSize: 16, textAlign: "center" }}>
        {d.description ||
          (edit
            ? screen === "chat"
              ? "Add description..."
              : "Add group description"
            : "")}
      </Text>
    </Pressable>
  );
  const security = "Messages are encrypted. Brelap manages the keys.";
  const intro = (
    <View style={{ alignItems: "center", paddingTop: 10, paddingBottom: 22 }}>
      <Text
        style={{
          padding: 7,
          borderRadius: 10,
          backgroundColor: "#fff",
          color: gray,
        }}
      >
        Today
      </Text>
      <Text
        style={{
          marginVertical: 10,
          padding: 12,
          borderRadius: 10,
          backgroundColor: "#fff1ce",
          width: "82%",
          textAlign: "center",
          fontSize: 14,
          color: "#57534e",
        }}
      >
        {ico("lock", "#57534e", 12)} {security}
      </Text>
      <View
        style={{
          ...center,
          gap: 11,
          width: "83%",
          borderRadius: 28,
          backgroundColor: "#fffffff5",
          padding: 22,
        }}
      >
        {face(68)}
        <Text style={{ ...text, fontWeight: "500", textAlign: "center" }}>
          {d.creator === uid ? "You created this group" : d.title}
        </Text>
        <Text style={sub}>Group · {count}</Text>
        {description}
        {[
          [add, "account-plus-outline", "Add members", () => set("add")],
          [link, "link-variant", "Invite via link or QR code", invite],
        ].map(([ok, icon, label, press]: any) =>
          ok ? (
            <Pressable
              key={label}
              onPress={press}
              style={{
                ...row,
                ...center,
                borderWidth: 1,
                borderColor: "#dedede",
                width: "100%",
                height: 44,
                gap: 8,
                borderRadius: 24,
              }}
            >
              {ico(icon, groupBlue, 19)}
              <Text style={{ fontSize: 15, color: groupBlue }}>{label}</Text>
            </Pressable>
          ) : null,
        )}
      </View>
    </View>
  );
  function confirm(action: string, label: string, detail: string) {
    Alert.alert(label, detail, [
      { text: "Cancel" },
      { text: label, style: "destructive", onPress: () => act(action) },
    ]);
  }
  const fav = () => pins.toggle(id);
  const securityInfo = () =>
    Alert.alert(
      "Encryption",
      security + " New members can read messages sent after they join.",
    );
  const mediaKey = "hideGroupMedia:" + uid + ":" + id;
  const [hidden, hide] = useState(false);
  useEffect(() => {
    Storage.getItem(mediaKey).then((v) => hide(v === "1"));
  }, [mediaKey]);
  const locked = lock.ids.includes(id);
  const [events, history] = useState<any[]>([]);
  useEffect(() => {
    if (screen === "Member changes")
      group("events", id)
        .then(history)
        .catch(() => Alert.alert("Could not load member changes"));
  }, [screen, id]);
  const settings = (
    <View>
      <Item
        icon="image-outline"
        title="Media visibility"
        info={hidden ? "Hidden on this device" : "Visible on this device"}
        press={async () => {
          await Storage.setItem(mediaKey, hidden ? "0" : "1");
          hide(!hidden);
        }}
      />
      <Item
        title="Encryption"
        info={security}
        icon="lock-outline"
        press={securityInfo}
      />
      <Item
        title="Disappearing messages"
        info={timer(d.days)}
        icon="timer-outline"
        press={() =>
          edit
            ? set("days")
            : Alert.alert("Only admins can change this setting")
        }
      />
      <Item
        title="Chat lock"
        info="Lock and hide this chat on this device."
        icon="chat-outline"
        press={() => lock.toggle(id)}
        tail={
          <View
            style={{
              ...row,
              width: 54,
              height: 33,
              borderRadius: 18,
              padding: 3,
              borderWidth: 2,
              borderColor: locked ? groupBlue : "#9da4a6",
              justifyContent: locked ? "flex-end" : "flex-start",
            }}
          >
            <View
              style={{
                ...center,
                width: 23,
                height: 23,
                borderRadius: 12,
                backgroundColor: locked ? groupBlue : "#9da4a6",
              }}
            >
              {ico(locked ? "check" : "minus", "white", 16)}
            </View>
          </View>
        }
      />
      {admin && (
        <Item
          title="Group permissions"
          icon="cog-outline"
          press={() => set("permissions")}
        />
      )}
      <Item
        title="Restricted chat"
        icon="shield-half-full"
        info={d.send_all ? "Off" : "Only admins can send messages"}
        press={() =>
          admin
            ? set("send_all")
            : Alert.alert("Only admins can change this setting")
        }
      />
      <View
        style={{
          ...border,
          borderTopWidth: 0.5,
          borderTopColor: line,
          paddingVertical: 10,
        }}
      >
        <Item
          title="Create a similar group"
          icon="account-multiple-plus"
          info="Start with the same members that you can add or remove."
          press={() => set("similar")}
        />
      </View>
      <Item
        title={pins.has(id) ? "Remove from Favourites" : "Add to Favourites"}
        icon="heart-outline"
        press={fav}
      />
      <Item
        title="Export chat"
        icon="export-variant"
        press={() =>
          Alert.alert(
            "Export loaded messages?",
            "The shared copy will contain readable text.",
            [
              { text: "Cancel" },
              {
                text: "Export",
                onPress: () =>
                  Share.share({
                    message: [
                      d.title,
                      ...posts
                        .slice()
                        .reverse()
                        .map(
                          (p: any) =>
                            new Date(p.sent).toLocaleString() +
                            " " +
                            (people.find((x) => x.id === p.author)?.name ||
                              "Member") +
                            ": " +
                            (p.body.startsWith("fxmedia:")
                              ? "[Attachment]"
                              : p.body),
                        ),
                    ].join("\n"),
                  }),
              },
            ],
          )
        }
      />
      <Item
        danger
        title="Clear chat"
        icon="minus-circle-outline"
        press={() =>
          confirm(
            "clear",
            "Clear chat",
            "Remove your message history for this group?",
          )
        }
      />
      <View style={{ height: 1, backgroundColor: line }} />
      <Item
        danger
        title="Leave group"
        icon="logout"
        press={() =>
          confirm(
            "leave",
            "Leave group",
            "You will lose access to this chat. Leaving as the last member deletes it.",
          )
        }
      />
      <Item
        danger
        title="Report group"
        icon="thumb-down-outline"
        press={() => go("Report group")}
      />
      {!!d.created_at && (
        <Text style={{ ...sub, padding: 22 }}>
          Created by{" "}
          {d.creator === uid
            ? "You"
            : people.find((x) => x.id === d.creator)?.name || "a member"}
          , {new Date(d.created_at).toLocaleString()}
        </Text>
      )}
    </View>
  );
  function person(p: any) {
    const own = p.id === uid;
    return (
      <Pressable
        key={p.id}
        onPress={() =>
          own
            ? go("Member tag", p.tag)
            : Alert.alert(p.name, "Call this member", [
                {
                  text: "Voice",
                  onPress: () => dial({ ...p, full_name: p.name }, false),
                },
                {
                  text: "Video",
                  onPress: () => dial({ ...p, full_name: p.name }, true),
                },
                { text: "Cancel" },
              ])
        }
        style={{ ...row, gap: 16, paddingHorizontal: 17, minHeight: 72 }}
      >
        <Avatar person uri={p.avatar_url} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={text}>{own ? "You" : p.name}</Text>
          {(p.tag || own) && (
            <Text style={{ ...sub, color: groupBlue }}>
              {p.tag || "Add member tag"}
            </Text>
          )}
        </View>
        {p.id === d.admin_id && <Text style={{ color: gray }}>Admin</Text>}
      </Pressable>
    );
  }
  const members = (
    <View>
      <View style={{ ...row, paddingHorizontal: 16 }}>
        <Text style={{ ...sub, flex: 1 }}>{count}</Text>
        {btn("magnify", "Search members", () => go("Find members"), gray)}
      </View>
      {add && (
        <Pressable
          onPress={() => set("add")}
          style={{ ...row, padding: 16, gap: 16 }}
        >
          <View
            style={{
              ...center,
              width: 44,
              height: 44,
              borderRadius: 24,
              backgroundColor: groupBlue,
            }}
          >
            {ico("account-plus", "white")}
          </View>
          <Text style={text}>Add members</Text>
        </Pressable>
      )}
      {d.requests?.map((p: any) => (
        <Item
          key={p.id}
          title={p.name}
          info="Request to join"
          press={() =>
            Alert.alert("Request to join", p.name, [
              { text: "Approve", onPress: () => act("approve", p.id) },
              { text: "Decline", onPress: () => act("deny", p.id) },
              { text: "Cancel" },
            ])
          }
        />
      ))}
      {me && person(me)}
      {others.map(person)}
      <Item
        title="View member changes"
        icon="account-clock-outline"
        press={() => go("Member changes")}
      />
    </View>
  );
  const menu = () =>
    Alert.alert(d.title, undefined, [
      {
        text: "Members",
        onPress: () => {
          pick("Members");
          info();
        },
      },
      {
        text: "Settings",
        onPress: () => {
          pick("Settings");
          info();
        },
      },
      { text: "Cancel" },
    ]);
  const header = (
    <View
      style={{
        ...row,
        ...border,
        height: 60,
        paddingHorizontal: 4,
        backgroundColor: "white",
      }}
    >
      {btn("arrow-left", "Back", back)}
      {screen === "chat" || small ? (
        <Pressable
          onPress={() => {
            details().catch(() => {});
            info();
          }}
          style={{ ...row, gap: 10, flex: 1 }}
        >
          <Avatar uri={d.photo} size={screen === "chat" ? 38 : 44} />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{
                ...text,
                fontSize: small && screen === "info" ? 22 : 18,
              }}
            >
              {d.title}
            </Text>
            {screen === "chat" && (
              <Text numberOfLines={1}>{names || count}</Text>
            )}
          </View>
        </Pressable>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {screen === "chat" ? (
        <Pressable onPress={() => go("Call")} style={{ ...row, padding: 10 }}>
          {ico("video-outline", "#111", 27)}
          {ico("menu-down")}
        </Pressable>
      ) : (
        <>
          {btn("cards-heart-outline", "Favourites", fav)}
          {link && btn("qrcode", "QR code", invite)}
        </>
      )}
      {btn("dots-vertical", "Group menu", menu)}
    </View>
  );
  const isForm = ["Description", "Member tag", "Report group"].includes(screen);
  return (
    <Modal visible animationType="slide" onRequestClose={back}>
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{ flex: 1, backgroundColor: "white" }}
      >
        <ChatDock>
          {screen === "chat" ? (
            <>
              {header}
              <View style={{ flex: 1, backgroundColor: "#f7f0e7" }}>
                <ChatWallpaper />
                {children(intro, admin || d.send_all, { ...d, hidden })}
              </View>
            </>
          ) : screen === "info" ? (
            <>
              {header}
              <ScrollView
                stickyHeaderIndices={[1]}
                onScroll={(e) => shrink(e.nativeEvent.contentOffset.y > 125)}
                scrollEventThrottle={16}
              >
                <View style={{ ...border, paddingBottom: 6 }}>
                  <View style={{ ...center, gap: 9 }}>
                    {face(126)}
                    <Text style={{ ...text, fontSize: 25 }}>{d.title}</Text>
                    <Text style={sub}>Group · {count}</Text>
                    {description}
                  </View>
                  <View
                    style={{
                      ...row,
                      ...border,
                      paddingVertical: 22,
                      paddingHorizontal: 12,
                    }}
                  >
                    {[
                      ["Call", "video-outline", () => go("Call")],
                      [
                        "Status",
                        "circle-multiple-outline",
                        () => postStory(true),
                      ],
                      [
                        "Share",
                        "share-variant-outline",
                        link
                          ? invite
                          : () => Alert.alert("Only admins can share invites"),
                      ],
                      ["Search", "magnify", () => go("Search")],
                    ].map(([label, icon, press]: any) => (
                      <Pressable
                        key={label}
                        onPress={press}
                        style={{ ...center, flex: 1, gap: 8 }}
                      >
                        <View
                          style={{
                            ...center,
                            width: 68,
                            height: 52,
                            borderRadius: 30,
                            backgroundColor: "#f6f6f6",
                          }}
                        >
                          {ico(icon)}
                        </View>
                        <Text>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Item
                    title="Add to lists"
                    icon="account-box-multiple-outline"
                    press={() =>
                      Alert.alert("Favourites", d.title, [
                        { text: pins.has(id) ? "Remove" : "Add", onPress: fav },
                        { text: "Cancel" },
                      ])
                    }
                  />
                </View>
                <View
                  style={{
                    ...row,
                    ...center,
                    backgroundColor: "white",
                    height: 58,
                  }}
                >
                  {["Members", "Settings"].map((t, i) => (
                    <Pressable
                      key={t}
                      style={{ ...center, width: 94, height: 54 }}
                      onPress={() => pager.move(i)}
                    >
                      <Text
                        style={{
                          fontSize: 16,
                          color: t === tab ? "#111" : gray,
                        }}
                      >
                        {t}
                      </Text>
                    </Pressable>
                  ))}
                  <Animated.View
                    style={{
                      position: "absolute",
                      bottom: 0,
                      width: 65,
                      height: 3,
                      backgroundColor: groupBlue,
                      transform: [
                        {
                          translateX: pager.x.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-47, 47],
                          }),
                        },
                      ],
                    }}
                  />
                </View>
                <OrderPager swipe={pager} inline>
                  {(t) => (
                    <View onLayout={() => {}}>
                      {t === "Members" ? members : settings}
                    </View>
                  )}
                </OrderPager>
              </ScrollView>
            </>
          ) : screen === "QR" ? (
            <>
              <Bar title="Group invite" back={info} />
              <View style={{ ...center, padding: 28, gap: 18 }}>
                <QRCode value={qr} size={210} />
                <Text style={text}>{d.title}</Text>
                <Text selectable style={sub}>
                  {qr}
                </Text>
                <Item
                  title="Share group invite"
                  icon="share-variant-outline"
                  press={() => Share.share({ message: qr })}
                />
              </View>
            </>
          ) : ["add", "similar"].includes(screen) ? (
            <NewGroup
              close={info}
              initial={screen === "similar" ? others : []}
              existing={screen === "add" ? d : null}
              done={(g: any) => {
                if (g) {
                  close();
                  Alert.alert(
                    "Group created",
                    "Open your new group from Groups.",
                  );
                } else {
                  details();
                  info();
                  Alert.alert(
                    "Member selected",
                    "Mutual followers are added directly when permitted. Other people receive an invitation.",
                  );
                }
              }}
            />
          ) : ["permissions", "days", ...permissions.map((p) => p[0])].includes(
              screen,
            ) ? (
            <Options {...{ screen, set, save }} data={d} back={info} />
          ) : (
            <>
              <Bar title={screen} back={back}>
                {isForm &&
                  btn(
                    "check",
                    "Save",
                    () => {
                      if (screen === "Report group" && !value.trim()) return;
                      screen === "Description"
                        ? save({ description: value })
                        : act(
                            screen === "Member tag" ? "tag" : "report",
                            value.trim(),
                          );
                    },
                    groupBlue,
                  )}
              </Bar>
              <ScrollView keyboardShouldPersistTaps="handled">
                {screen !== "Call" && screen !== "Member changes" && (
                  <TextInput
                    autoFocus
                    placeholder={isForm ? screen : "Search"}
                    multiline={isForm}
                    value={value}
                    onChangeText={type}
                    maxLength={screen === "Member tag" ? 30 : 512}
                    style={{ ...text, padding: 18, ...border }}
                  />
                )}
                {screen === "Call" ? (
                  <>
                    <Text style={{ ...sub, padding: 18 }}>
                      Call a member, then add others from the call.
                    </Text>
                    {others.map(person)}
                  </>
                ) : screen === "Member changes" ? (
                  events.length ? (
                    events.map((e, i) => (
                      <View key={i} style={{ padding: 18, ...border }}>
                        <Text style={text}>{e.name}</Text>
                        <Text style={sub}>
                          {e.kind} · {new Date(e.stamp).toLocaleString()}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text style={{ ...sub, padding: 18 }}>
                      No recent member changes.
                    </Text>
                  )
                ) : screen === "Search" ? (
                  posts
                    .filter(
                      (p: any) =>
                        !p.body.startsWith("fxmedia:") &&
                        p.body.toLowerCase().includes(value.toLowerCase()),
                    )
                    .map((p: any) => (
                      <Text key={p.seq} style={{ padding: 16, ...text }}>
                        {p.body}
                      </Text>
                    ))
                ) : screen === "Find members" ? (
                  people
                    .filter((p) =>
                      p.name?.toLowerCase().includes(value.toLowerCase()),
                    )
                    .map(person)
                ) : null}
              </ScrollView>
            </>
          )}
          {busy && (
            <ActivityIndicator
              style={{ position: "absolute", top: 65, alignSelf: "center" }}
            />
          )}
          {lock.prompt}
          {story && (
            <CreateStory
              close={() => postStory(false)}
              refresh={() => postStory(false)}
            />
          )}
        </ChatDock>
      </SafeAreaView>
    </Modal>
  );
}
