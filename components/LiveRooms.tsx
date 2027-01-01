import {Switch} from "./GlassSwitch";
import * as Picker from "expo-image-picker";
import {
  uploadMediaFromUri,
  getPublicMediaUrl,
} from "../data/fixoraRepository";
import { Animated, Image } from "react-native";
import { Dialog as Alert } from "./Dialogs";
import { useState, useEffect, useCallback } from "react";
import { Pressable, ScrollView } from "./TouchFeedback";
import {
  View,
  Text,
  Modal,
  Platform,

  TextInput,
  StyleSheet,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Radio, Calendar, EyeOff, Video, X } from "lucide-react-native";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { listMessageRecipients } from "../data/fixoraRepository";
import { colors } from "../constants/theme";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LiveStage } from "./LiveStage";
type Room = {
  flyer?: string;
  following?: boolean;
  id: string;
  title: string;
  host: string;
  display_name: string;
  starts: string;
  live: boolean;
};
function Halo({ uri }: { uri?: string }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const motion = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(pulse, {
            toValue,
            duration: 1050,
            useNativeDriver: true,
          }),
        ),
      ),
    );
    motion.start();
    return () => motion.stop();
  }, [pulse]);
  return (
    <View
      style={{ height: 70, justifyContent: "center", alignItems: "center" }}
    >
      <Animated.View
        style={{
          position: "absolute",
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: "#368aff",
          opacity: pulse.interpolate({
            inputRange: [0, 1],
            outputRange: [0.7, 0.12],
          }),
          transform: [
            {
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.2],
              }),
            },
          ],
        }}
      />
      <View
        style={{
          borderRadius: 30,
          borderWidth: 2,
          borderColor: colors.blue,
          padding: 2,
          backgroundColor: "white",
        }}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={{ width: 48, height: 48, borderRadius: 24 }}
          />
        ) : (
          <Radio color={colors.blue} size={48} />
        )}
      </View>
      <Text
        style={{
          position: "absolute",
          bottom: 1,
          backgroundColor: colors.blue,
          color: "white",
          fontWeight: "900",
          fontSize: 10,
          paddingHorizontal: 7,
          paddingVertical: 3,
          borderRadius: 8,
        }}
      >
        LIVE
      </Text>
    </View>
  );
}
export function LiveRooms({
  profile,
  composer = false,
  settings = false,
}: {
  profile?: string;
  composer?: boolean;
  settings?: boolean;
}) {
  const { session } = useAuth(),
    uid = session?.user.id;
  const [flyer, selectFlyer] = useState<Picker.ImagePickerAsset>();
  const [remind,reminder]=useState(false)
  const [announce, notify] = useState(false),
    [hidden, dismiss] = useState<string[]>([]);
  const promote = (id: string) => {
    show(false);
    router.push(("/boost?id=" + id) as never);
  };
  const [faces, avatars] = useState<Record<string, string>>({});
  const [rooms, set] = useState<Room[]>([]),
    [open, show] = useState(false),
    [privacy, hide] = useState(false),
    [title, type] = useState(""),
    [stage, setStage] = useState<{ room?: Room; watchId?: string }>(),
    [date, when] = useState(""),
    [later, schedule] = useState(false),
    [busy, lock] = useState(false),
    [failed, fail] = useState(false);
  const router = useRouter();
  const { live } = useLocalSearchParams<{ live?: string }>();
  // Only the feed instance consumes notification links. Never open a camera
  // from a deep link. The ticket issuer validates audience and room freshness.
  useEffect(() => {
    if (
      !uid ||
      profile ||
      composer ||
      settings ||
      !live ||
      Platform.OS !== "android"
    )
      return;
    router.setParams({ live: undefined });
    if (
      typeof live === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(live)
    ) {
      setStage((current) => current ?? { watchId: live });
    }
  }, [uid, profile, composer, settings, live, router]);
  const reload = useCallback(async () => {
    if (!uid) return;
    const { data, error } = await supabase.rpc("live_list", {
      profile_id: profile || null,
    });
    fail(!!error);
    if (!error) {
      const rows: Room[] = data || [];
      set(rows);
      if (rows.length) {
        const res = await supabase
          .from("profiles")
          .select("id,avatar_url")
          .in(
            "id",
            rows.map((x) => x.host),
          );
        if (res.data)
          avatars(
            Object.fromEntries(res.data.map((x) => [x.id, x.avatar_url])),
          );
      }
    }
  }, [uid, profile]);
  useEffect(() => {
    if (!uid || ((settings || composer) && !open)) return;
    void reload();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void reload();
    }, 30000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void reload();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [reload, open, uid]);
  if (!uid) return null;
  async function launch(room?: Room) {
    if (busy) return;
    const scheduled = !room && later;
    const time = new Date(date.trim().replace(" ", "T"));
    if (
      scheduled &&
      (!Number.isFinite(time.valueOf()) || time.valueOf() <= Date.now())
    )
      return Alert.alert(
        "Choose a future date",
        "Use local time, for example 2027-03-18 17:30.",
      );
    if (!scheduled) {
      if (Platform.OS !== "android")
        return Alert.alert("Live is available on Android");
      setStage({ room });
      return;
    }
    lock(true);
    try {
      let flyer_url = null;
      if (flyer) {
        const mime = flyer.mimeType || "image/jpeg";
        const file = await uploadMediaFromUri(
          "product-media",
          "live/" + Date.now() + "." + mime.split("/")[1],
          flyer.uri,
          mime,
        );
        flyer_url = getPublicMediaUrl("product-media", file.path);
      }
      const { data, error } = await supabase.rpc("plan_live", {
        flyer_url,
        announce,remind,
        caption: title.trim(),
        scheduled: scheduled ? time.toISOString() : null,
      });
      if (error || !data) throw error;
      if (scheduled) {
        schedule(false);
        selectFlyer(undefined);
        notify(false);reminder(false);
        type("");
        when("");
        await reload();
        Alert.alert(
          "Live video scheduled",
          "Promote the announcement now or promote the stream from Live settings when you start.",
          [
            { text: "Done" },
            { text: "Promote announcement", onPress: () => promote(data) },
          ],
        );
        return;
      }
    } catch (e: any) {
      Alert.alert(
        "Could not open Live",
        e?.message || "Try again in a moment.",
      );
    } finally {
      lock(false);
    }
  }
  function card(r: Room) {
    const mine = r.host === uid;
    if (r.live && !mine && !r.following && hidden.includes(r.id)) return null;
    if(!profile && !settings && !composer){
      const art=r.flyer || faces[r.host];
      return <Pressable key={r.id} accessibilityLabel={r.title}
        onPress={()=>mine||r.live?void launch(r):Alert.alert(r.title,new Date(r.starts).toLocaleString())}
        style={{width:92,height:136,overflow:"hidden",borderRadius:16,backgroundColor:"#20293b",justifyContent:"space-between",padding:7}}>
        {!!art&&<Image source={{uri:art}} style={StyleSheet.absoluteFillObject} resizeMode="cover"/>}
        <View style={[StyleSheet.absoluteFillObject,{backgroundColor:"#07132666"}]}/>
        <Text numberOfLines={1} style={{color:"white",alignSelf:"flex-start",backgroundColor:r.live?"#cc1246":"#22314e",padding:4,borderRadius:7,fontWeight:"700",fontSize:11}}>
          {r.live?"● LIVE":new Date(r.starts).toLocaleDateString(undefined,{month:"short",day:"numeric"})}
        </Text>
        {mine?<Text onPress={e=>{e.stopPropagation();promote(r.id)}} style={{color:"white",fontSize:12,fontWeight:"700",paddingVertical:6}}>{r.live?"Boost Live":"Promote"}</Text>:
          r.live&&!r.following?<Text onPress={e=>{e.stopPropagation();dismiss(v=>[...v,r.id])}} style={{color:"white",fontSize:11}}>Suggested ✕</Text>:null}
        <Text numberOfLines={2} style={{color:"white",fontSize:12,fontWeight:"700"}}>{mine?r.title:r.display_name}</Text>
      </Pressable>
    }
    if (r.live)
      return (
        <Pressable
          key={r.id}
          onPress={() => void launch(r)}
          style={{
            width: 136,
            padding: 5,
            backgroundColor: "#f3f7ff",
            borderRadius: 21,
            marginRight: 8,
          }}
        >
          <Halo uri={r.flyer || faces[r.host]} />
          {!mine && !r.following && (
            <Text
              accessibilityLabel="Dismiss suggested live"
              onPress={(e) => {
                e.stopPropagation();
                dismiss((v) => [...v, r.id]);
              }}
              style={{ textAlign: "center", padding: 7 }}
            >
              Suggested ✕
            </Text>
          )}
          <Text
            style={{
              textAlign: "center",
              color: colors.blue,
              fontWeight: "700",
            }}
            onPress={
              mine
                ? (e) => {
                    e.stopPropagation();
                    promote(r.id);
                  }
                : undefined
            }
          >
            {mine ? "Boost Live" : "Join Live"}
          </Text>
          <Text
            style={{
              textAlign: "center",
              fontWeight: "700",
              fontSize: 12,
              marginBottom: 6,
            }}
            numberOfLines={1}
          >
            {r.display_name}
          </Text>
        </Pressable>
      );
    return (
      <Pressable
        key={r.id}
        onPress={() => {
          if (mine || r.live) void launch(r);
          else Alert.alert(r.title, new Date(r.starts).toLocaleString());
        }}
        style={s.card}
      >
        {!!r.flyer && (
          <Image
            source={{ uri: r.flyer }}
            style={{ height: 92, width: 160, borderRadius: 12 }}
          />
        )}
        {mine && (
          <Text
            style={{ color: colors.blue, paddingVertical: 9 }}
            onPress={(e) => {
              e.stopPropagation();
              promote(r.id);
            }}
          >
            Promote announcement
          </Text>
        )}
        <Text
          style={{ fontWeight: "800", color: r.live ? "#c70042" : colors.blue }}
        >
          {r.live ? "● LIVE" : new Date(r.starts).toLocaleString()}
        </Text>
        <Text style={s.title} numberOfLines={2}>
          {r.title}
        </Text>
        <Text numberOfLines={1}>
          {mine ? (r.live ? "Reconnect" : "Start broadcast") : r.display_name}
        </Text>
      </Pressable>
    );
  }
  if (stage)
    return (
      <LiveStage
        roomId={stage.watchId ?? stage.room?.id}
        host={!stage.watchId && (!stage.room || stage.room.host === uid)}
        title={stage.room?.title || title.trim() || "Live on Brelap"}
        close={() => {
          setStage(undefined);
          void reload();
        }}
      />
    );
  if (profile)
    return rooms.length ? (
      <ScrollView horizontal>{rooms.map(card)}</ScrollView>
    ) : null;
  return (
    <>
      <Pressable
        onPress={() => show(true)}
        style={settings ? s.setting : composer ? s.tile : s.entry}
      >
        <Radio size={22} color="#db1544" />
        <Text style={s.label}>
          {settings ? "Live and story privacy" : "Live"}
        </Text>
      </Pressable>
      {!composer && !settings && rooms.length > 0 && (
        <>{rooms.map(card)}</>
      )}
      {open && (
        <Modal
          animationType="slide"
          onRequestClose={() => (privacy ? hide(false) : show(false))}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
            <View style={s.top}>
              <Text style={{ fontWeight: "800", fontSize: 21 }}>
                {privacy ? "Hide story and Live from" : "Live video"}
              </Text>
              <Pressable
                accessibilityLabel="Close"
                onPress={() => (privacy ? hide(false) : show(false))}
              >
                <X />
              </Pressable>
            </View>
            {privacy ? (
              <Audience />
            ) : (
              <ScrollView
                contentContainerStyle={{ padding: 20, gap: 14 }}
                keyboardShouldPersistTaps="handled"
              >
                <View
                  style={{
                    backgroundColor: "#14151a",
                    borderRadius: 24,
                    padding: 22,
                    gap: 13,
                  }}
                >
                  <Video color="white" size={32} />
                  <Text
                    style={{ color: "white", fontSize: 22, fontWeight: "800" }}
                  >
                    Go live on Brelap
                  </Text>
                  <Text
                    style={{ color: "white", fontSize: 16, lineHeight: 23 }}
                  >
                    Preview your camera privately in Brelap. When you go live,
                    signed-in members can watch unless you’ve hidden your story
                    from them.
                  </Text>
                </View>
                <TextInput
                  value={title}
                  maxLength={100}
                  onChangeText={type}
                  style={s.input}
                  placeholder="Video title"
                />
                <Pressable style={s.setting} onPress={() => hide(true)}>
                  <EyeOff />
                  <Text style={s.label}>Hide story and Live from…</Text>
                </Pressable>
                <View style={s.setting}>
                  <Calendar />
                  <Text style={[s.label, { flex: 1 }]}>Schedule for later</Text>
                  <Switch value={later} onValueChange={schedule} />
                </View>
                {later ? (
                  <>
                    {flyer && (
                      <Image
                        source={{ uri: flyer.uri }}
                        style={{ height: 150, borderRadius: 16 }}
                      />
                    )}
                    <Pressable
                      style={s.setting}
                      onPress={async () => {
                        if (flyer) return selectFlyer(undefined);
                        try {
                          const result = await Picker.launchImageLibraryAsync({
                            mediaTypes: ["images"],
                            quality: 0.82,
                          });
                          if (!result.canceled) selectFlyer(result.assets[0]);
                        } catch {
                          Alert.alert("Could not open photos");
                        }
                      }}
                    >
                      <Text style={s.label}>
                        {flyer
                          ? "Use my profile photo"
                          : "Choose flyer · defaults to profile photo"}
                      </Text>
                    </Pressable>
                    <View style={s.setting}>
                      <Text style={[s.label, { flex: 1 }]}>
                        Announce to followers now
                      </Text>
                      <Switch value={announce} onValueChange={v=>{notify(v);if(v)reminder(false)}} />
                    </View>
                    <View style={s.setting}>
                      <Text style={[s.label,{flex:1}]}>Announce 30 minutes before Live</Text>
                      <Switch value={remind} onValueChange={v=>{reminder(v);if(v)notify(false)}} />
                    </View>
                    <Text style={s.copy}>
                      Start time on this device · YYYY-MM-DD HH:MM
                    </Text>
                    <TextInput
                      value={date}
                      onChangeText={when}
                      placeholder="2027-03-18 17:30"
                      style={s.input}
                    />
                  </>
                ) : null}
                <Pressable
                  disabled={busy}
                  onPress={() => launch()}
                  style={{
                    backgroundColor: colors.blue,
                    padding: 17,
                    borderRadius: 18,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 17,
                      color: "white",
                      textAlign: "center",
                      fontWeight: "800",
                    }}
                  >
                    {busy
                      ? "Please wait…"
                      : later
                        ? "Schedule live video"
                        : "Open camera preview"}
                  </Text>
                </Pressable>
                <Text style={s.title}>Live and upcoming</Text>
                {failed ? (
                  <Text onPress={reload}>Unable to refresh. Tap to retry.</Text>
                ) : rooms.length ? (
                  rooms.map(card)
                ) : (
                  <Text style={s.copy}>
                    No broadcasts right now. Start one or schedule a time above.
                  </Text>
                )}
              </ScrollView>
            )}
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
function Audience() {
  const [q, type] = useState(""),
    [people, list] = useState<any[]>([]),
    [hidden, update] = useState<string[]>([]),
    [ready, set] = useState(false),
    [busy, lock] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from("story_exclusions")
          .select("viewer_id");
        if (error) throw error;
        const ids = data.map((row) => row.viewer_id);
        const members = await listMessageRecipients(q);
        const extra =
          !q && ids.length
            ? (
                await supabase
                  .from("profiles")
                  .select("id,username,full_name")
                  .in("id", ids)
              ).data || []
            : [];
        if (active) {
          list(
            Array.from(
              new Map([...extra, ...members].map((r) => [r.id, r])).values(),
            ),
          );
          update(ids);
          set(true);
        }
      } catch {
        if (active) Alert.alert("Could not load audience");
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);
  async function toggle(id: string) {
    if (!ready || busy) return;
    lock(true);
    try {
      const remove = hidden.includes(id);
      const { error } = remove
        ? await supabase.from("story_exclusions").delete().eq("viewer_id", id)
        : await supabase.from("story_exclusions").insert({ viewer_id: id });
      if (error) throw error;
      update((old) => (remove ? old.filter((x) => x !== id) : [...old, id]));
    } catch {
      Alert.alert("Could not update audience");
    } finally {
      lock(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 20, gap: 14 }}
    >
      <Text style={s.copy}>
        Selected members can’t open your stories or join new live sessions.
        Changes save immediately. This won’t revoke media already shared or
        downloaded.
      </Text>
      <TextInput
        style={s.input}
        placeholder="Search people"
        value={q}
        onChangeText={type}
      />
      {people.map((p) => (
        <Pressable
          key={p.id}
          style={s.setting}
          disabled={busy}
          onPress={() => toggle(p.id)}
        >
          <Text style={[s.label, { flex: 1 }]}>
            {p.full_name || p.username}
          </Text>
          <Switch
            disabled={busy}
            value={hidden.includes(p.id)}
            onValueChange={() => toggle(p.id)}
          />
        </Pressable>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  top: {
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  setting: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    paddingVertical: 13,
  },
  tile: {
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    padding: 10,
    minWidth: 76,
    borderRadius: 18,
    backgroundColor: "#f5f6f8",
  },
  entry: {
    width: 92,height:136,
    borderRadius: 20,
    backgroundColor: "#f4f5f8",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  card: {
    padding: 16,
    gap: 7,
    backgroundColor: "#f5f6f9",
    minWidth: 180,
    maxWidth: 248,
    borderRadius: 18,
    margin: 4,
  },
  label: { fontSize: 16, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "800" },
  input: {
    padding: 15,
    backgroundColor: "#f2f4f6",
    borderRadius: 17,
    fontSize: 16,
  },
  copy: { fontSize: 16, lineHeight: 23, color: "#454851" },
});
