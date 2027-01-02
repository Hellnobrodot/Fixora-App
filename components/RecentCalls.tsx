import {callDelta} from "../data/callSync";
import Storage from "@react-native-async-storage/async-storage";
import { ArrowLeft, Star } from "./StudioIcons";
import { Modal } from "react-native";
import {Dialog as Alert} from "./Dialogs";
import {inbox} from "../data/chat";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  getOrCreateConversation,
  listMessageRecipients,
} from "../data/fixoraRepository";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Text, TextInput, View, StyleSheet } from "react-native";
import {
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Search,
  UserRound,
} from "./StudioIcons";
import { Image } from "./DeviceImage";
import { Pressable } from "./TouchFeedback";
import { useDial } from "./Calls";
import { useCachedRows } from "../data/screenCache";
import { type CallRecord, describeCall } from "../data/callTimeline";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";
type Person = {
  id: string;
  username?: string;
  full_name?: string;
  avatar_url?: string;
};
type RecordRow = CallRecord & { person: Person };
export function RecentCalls({ open,active=true }: { open: (id: string) => void; active?:boolean }) {
  const [rows, set, , uid] = useCachedRows<RecordRow>("recent-calls-v1"),
    [query, search] = useState(""),
    [filter, pick] = useState("All"),
    [error, fail] = useState(false),
    [now, tick] = useState(Date.now),
    [limit, show] = useState(80),
    [more, allow] = useState(false);
  const dial = useDial();
  const [favorites, star] = useState<string[]>([]),
    [picker, selectMode] = useState<"Audio" | "Video" | "Favourites" | null>(
      null,
    ),
    [people, showPeople] = useState<Person[]>([]),
    [term, type] = useState("");
  const [contacts, setContacts] = useState<Person[]>([]);
  useEffect(() => {
    let live = true;
    if(!active)return;
    if (!uid || !favorites.length) {
      setContacts([]);
      return;
    }
    supabase
      .from("profiles")
      .select("id,username,full_name,avatar_url")
      .in("id", favorites)
      .then(({ data, error }) => {
        if (live) {
          if (error) fail(true);
          else setContacts(data || []);
        }
      });
    return () => {
      live = false;
    };
  }, [uid, favorites,active]);
  async function callContact(person: Person, video: boolean) {
    try {
      await getOrCreateConversation(person.id);
      await dial(person, video);
    } catch {
      Alert.alert("Could not connect this call");
    }
  }
  const key = "call-favorites:" + uid;
  useEffect(() => {
    let ok = true;
    star([]);
    if (uid)
      Storage.getItem(key)
        .then((x) => {
          if (ok && x) star(JSON.parse(x));
        })
        .catch(() => {});
    return () => {
      ok = false;
    };
  }, [key]);
  useEffect(() => {
    let ok = true;
    if (!picker) return;
    const search=term.trim().toLowerCase();
    const known=uid?inbox.get(uid)||[]:[];
    showPeople(known.map(c=>c.other_user).filter(p=>p?.id&&
      [p.full_name,p.username].join(" ").toLowerCase().includes(search)));
    const timer = setTimeout(
      () =>
        listMessageRecipients(term)
          .then((x) => {
            if (ok) showPeople(x);
          })
          .catch(() => {
            if (ok) Alert.alert("Could not load contacts");
          }),
      150,
    );
    return () => {
      clearTimeout(timer);
      ok = false;
    };
  }, [term, picker,uid]);
  function toggle(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((x) => x !== id)
      : [...favorites, id];
    star(next);
    Storage.setItem(key, JSON.stringify(next)).catch(() => {
      star(favorites);
      Alert.alert("Could not save favourites");
    });
  }

  useEffect(() => {
    if (!uid || !active) return;
    let live = true,
      version = 0;
    let snapshot=rows;
    async function sync() {
      const seq=++version;
      const data=await callDelta(null,snapshot,limit).catch(()=>null);
      if(!live||seq!==version)return;
      if(!data){fail(true);return}
      allow(data.length===limit&&limit<1000);
      fail(false);
      if(snapshot.length===data.length&&data.every((r,i)=>r===snapshot[i]))return;
      const other = (r: CallRecord) => (r.caller === uid ? r.callee : r.caller);
      const people=new Map(snapshot.map(c=>[other(c),c.person]));
      const ids=[...new Set<string>(data.map(other))].filter(id=>!people.has(id));
      for (let i = 0; i < ids.length; i += 60) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id,username,full_name,avatar_url")
          .in("id", ids.slice(i, i + 60));
        profiles?.forEach((p) => people.set(p.id, p));
      }
      if (live && seq === version) {
        set(snapshot=
          data.map((c) => ({
            ...c,
            person: people.get(other(c)) || { id: other(c) },
          })),
        );
        allow(data.length === limit && limit < 1000);
        fail(false);
        tick(Date.now());
      }
    }
    void sync();
    const sub = supabase
      .channel("history-tab-" + uid)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_call_history" },
        sync,
      )
      .subscribe();
    const timer = setInterval(() => tick(Date.now()), 5000);
    return () => {
      live = false;
      clearInterval(timer);
      void supabase.removeChannel(sub);
    };
  }, [uid, set, limit,active]);
  const filtered = useMemo(
    () =>
      rows.filter((c) => {
        const status = describeCall(c, uid || "", now);
        return (
          (filter === "All" ||
            (filter === "Missed" && status.missed && !status.mine) ||
            (filter === "Video" && c.video) ||
            (filter === "Voice" && !c.video)) &&
          [c.person.full_name, c.person.username]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase().trim())
        );
      }),
    [query, rows, now, filter, uid, favorites],
  );
  return (
    <>
      <Modal
        visible={!!picker}
        animationType="slide"
        onRequestClose={() => selectMode(null)}
      >
        <SafeAreaView style={{ flex: 1, padding: 18, gap: 16 }}>
          <View style={s.row}>
            <Pressable hitSlop={12} onPress={() => selectMode(null)}>
              <ArrowLeft />
            </Pressable>
            <Text style={s.title}>
              {picker === "Favourites" ? "Add favourites" : picker + " call"}
            </Text>
          </View>
          <TextInput
            autoFocus
            value={term}
            onChangeText={type}
            placeholder="Search Brelap members"
            style={{
              backgroundColor: "#f0f3fa",
              borderRadius: 22,
              padding: 14,
            }}
          />
          <FlatList
            data={people}
            keyExtractor={(x) => x.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                style={[s.row, { paddingVertical: 12 }]}
                onPress={async () => {
                  if (picker === "Favourites") return toggle(item.id);
                  const video = picker === "Video";
                  selectMode(null);
                  try {
                    await getOrCreateConversation(item.id);
                    await dial(item, video);
                  } catch {
                    Alert.alert("Could not connect this call");
                  }
                }}
              >
                {item.avatar_url ? (
                  <Image source={{ uri: item.avatar_url }} style={s.avatar} />
                ) : (
                  <UserRound size={24} />
                )}
                <Text style={[s.title, { flex: 1 }]}>
                  {item.full_name || item.username}
                </Text>
                {picker === "Favourites" ? (
                  <Star
                    color={colors.blue}
                    fill={
                      favorites.includes(item.id) ? colors.blue : "transparent"
                    }
                  />
                ) : picker === "Video" ? (
                  <Video />
                ) : (
                  <Phone />
                )}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
      <FlatList
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingTop: 8 }}>
            <View
              style={[
                s.row,
                {
                  backgroundColor: "#f4f5f7",
                  borderRadius: 24,
                  paddingHorizontal: 16,
                },
              ]}
            >
              <Search size={17} color="#697180" />
              <TextInput
                style={{ flex: 1, height: 44 }}
                value={query}
                onChangeText={search}
                placeholder="Search calls"
              />
            </View>
            <View style={s.row}>
              {(["Audio", "Video", "Favourites"] as const).map((label, i) => {
                const Icon = [Phone, Video, Star][i];
                return (
                  <Pressable
                    key={label}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      gap: 8,
                      paddingVertical: 16,
                      backgroundColor: label === filter ? "#deedff" : "#f4f6fa",
                      borderRadius: 17,
                    }}
                    onPress={() => {
                      if (label === "Favourites")
                        pick(filter === label ? "All" : label);
                      else {
                        showPeople([]);
                        type("");
                        selectMode(label);
                      }
                    }}
                  >
                    <Icon color={colors.ink} size={21} />
                    <Text style={{ fontSize: 14, fontFamily: "JakartaSemi" }}>
                      {i === 2 ? label : label + " call"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={s.row}>
              {["All", "Missed", "Video", "Voice"].map((k) => (
                <Pressable
                  key={k}
                  accessibilityState={{ selected: filter === k }}
                  onPress={() => pick(k)}
                  style={{
                    paddingVertical: 9,
                    paddingHorizontal: 13,
                    borderRadius: 22,
                    backgroundColor: filter === k ? "#deedff" : "#f4f5f7",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "JakartaSemi",
                      fontSize: 15,
                      color: filter === k ? colors.blue : colors.ink,
                    }}
                  >
                    {k}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={[s.title, { fontSize: 19, marginBottom: 6 }]}>
              {filter === "Favourites" ? "Favourites" : "Recent"}
            </Text>
            {filter === "Favourites" && (
              <>
                <Pressable
                  style={s.row}
                  onPress={() => {
                    type("");
                    showPeople([]);
                    selectMode("Favourites");
                  }}
                >
                  <Star color={colors.blue} />
                  <Text style={[s.title, { color: colors.blue }]}>
                    Add favourites
                  </Text>
                </Pressable>
                {contacts
                  .filter(
                    (p) =>
                      favorites.includes(p.id) &&
                      [p.full_name, p.username]
                        .join(" ")
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                  )
                  .map((p) => (
                    <View key={p.id} style={s.row}>
                      <Pressable
                        onPress={() => open(p.id)}
                        style={{
                          flex: 1,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        {p.avatar_url ? (
                          <Image
                            source={{ uri: p.avatar_url }}
                            style={s.avatar}
                          />
                        ) : (
                          <UserRound size={24} />
                        )}
                        <Text
                          numberOfLines={1}
                          style={[s.title, { flex: 1, fontSize: 14 }]}
                        >
                          {p.full_name || p.username}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Remove favourite"
                        hitSlop={5}
                        onPress={() => toggle(p.id)}
                      >
                        <Star
                          size={20}
                          color={colors.blue}
                          fill={colors.blue}
                        />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Voice call"
                        hitSlop={5}
                        onPress={() => callContact(p, false)}
                      >
                        <Phone size={22} />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Video call"
                        hitSlop={5}
                        onPress={() => callContact(p, true)}
                      >
                        <Video size={23} />
                      </Pressable>
                    </View>
                  ))}
              </>
            )}
            {error && (
              <Text style={{ fontFamily: "JakartaSemi" }}>
                Couldn’t refresh calls.
              </Text>
            )}
          </View>
        }
        data={filter === "Favourites" ? [] : filtered}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={
          filter === "Favourites" ? null : (
            <Text style={{ paddingVertical: 24, color: "#454c59" }}>
              No matching calls yet.
            </Text>
          )
        }
        ListFooterComponent={
          more && filter !== "Favourites" ? (
            <Pressable onPress={() => show(Math.min(limit + 100, 1000))}>
              <Text style={{ color: colors.blue, padding: 16 }}>
                Earlier calls
              </Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item: c }) => {
          const { mine, missed, detail } = describeCall(c, uid || "", now),
            person = c.person,
            name = person.full_name || person.username || "Brelap member",
            date = new Date(c.created_at);
          const Direction = mine
              ? PhoneOutgoing
              : missed
                ? PhoneMissed
                : PhoneIncoming,
            Icon = c.video ? Video : Phone;
          return (
            <View style={[s.row, { paddingVertical: 12 }]}>
              <Pressable
                onPress={() => open(person.id)}
                style={[s.row, { flex: 1 }]}
              >
                {person.avatar_url ? (
                  <Image source={{ uri: person.avatar_url }} style={s.avatar} />
                ) : (
                  <View style={s.avatar}>
                    <UserRound size={24} color={colors.blue} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    numberOfLines={1}
                    style={[s.title, missed && !mine && { color: "#cc294b" }]}
                  >
                    {name}
                  </Text>
                  <View style={s.row}>
                    <Direction
                      color={missed && !mine ? "#cc294b" : "#66707e"}
                      size={15}
                    />
                    <Text style={{ flex: 1, fontSize: 15, color: "#454c59" }}>
                      {detail} ·{" "}
                      {date.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}
                      ,{" "}
                      {date.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                  </View>
                </View>
              </Pressable>
              <Pressable
                hitSlop={5}
                accessibilityLabel="Toggle favourite"
                onPress={() => toggle(person.id)}
              >
                <Star
                  size={19}
                  fill={
                    favorites.includes(person.id) ? colors.blue : "transparent"
                  }
                  color={
                    favorites.includes(person.id) ? colors.blue : "#97a2b5"
                  }
                />
              </Pressable>
              <Pressable
                accessibilityLabel={(c.video ? "Video call " : "Call ") + name}
                onPress={() => dial(person, c.video)}
                style={{ padding: 10 }}
              >
                <Icon color={colors.ink} size={22} />
              </Pressable>
            </View>
          );
        }}
      />
    </>
  );
}
const s = StyleSheet.create({
  title: { fontFamily: "JakartaBold", fontSize: 16, color: colors.ink },
  avatar: {
    backgroundColor: "#e5f0fe",
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
});
