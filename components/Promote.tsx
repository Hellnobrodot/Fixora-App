import { useCachedRows } from "../data/screenCache";
import { Thumb } from "./StudioMedia";
import { StudioArt } from "./StudioArt";
import { FilledIcon } from "./FilledIcon";
import { useState, useEffect } from "react";
import { View, Text, TextInput, Share, StyleSheet, Alert } from "react-native";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { useRouter } from "expo-router";
import Motion, { FadeInDown } from "react-native-reanimated";
import { CheckCircle, ChevronRight, Share2 } from "./StudioIcons";
const goals = ["More post views", "More conversations", "More profile visits"];
export function Promote() {
  const uid = useAuth().session?.user.id;
  const router = useRouter();
  const [list, load] = useCachedRows<any>("promote-posts"),
    [post, select] = useState<any>(),
    [goal, pick] = useState(goals[0]),
    [stage, go] = useState(0),
    [copy, type] = useState(""),
    [message, note] = useState("Loading public posts…");
  useEffect(() => {
    if (!uid) return;
    let active = true;
    supabase
      .from("posts_feed")
      .select("id,body,view_count,like_count,media_urls")
      .eq("author_id", uid)
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (!active) return;
        if (data && !error) load(data);
        note(
          error ? "Unable to load posts" : "Publish a public post to begin.",
        );
      });
    return () => {
      active = false;
    };
  }, [uid]);
  const link =
    goal === goals[0]
      ? "community?post=" + post?.id
      : goal === goals[1]
        ? "chat?messageTo=" + uid
        : "profile/" + uid;
  async function share() {
    try {
      const res = await Share.share({
        message: copy.trim() + "\nfixora-standalone://" + link,
      });
      if (res.action === Share.sharedAction) {
        go(0);
      }
    } catch {
      Alert.alert("Could not open sharing");
    }
  }
  function button(label: string, onPress: () => void, secondary = false) {
    return (
      <Pressable
        style={[s.button, secondary && { backgroundColor: "#e7efff" }]}
        onPress={onPress}
      >
        <Text
          style={{
            fontFamily: "JakartaBold",
            color: secondary ? colors.blue : "white",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Motion.View
      key={stage}
      entering={FadeInDown.duration(220)}
      style={s.panel}
    >
      {stage === 0 && (
        <Pressable
          onPress={() => router.push("/boost" as never)}
          style={{
            borderRadius: 18,
            backgroundColor: "#1262ee",
            padding: 15,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: "white", fontSize: 18, fontWeight: "700" }}>
              Boost your reach
            </Text>
            <Text style={{ color: "white", fontSize: 13 }}>
              Paid boosts and results →
            </Text>
          </View>
          <StudioArt name="shop" size={110} />
        </Pressable>
      )}
      <Text style={s.title}>
        {
          [
            "Promote a post",
            "Choose a goal",
            "Choose a post",
            "Review and share",
          ][stage]
        }
      </Text>
      {stage === 0 && (
        <>
          {(
            [
              [
                "images",
                "Select your content",
                "Choose a public post from your profile.",
              ],
              [
                "people",
                "Choose your goal",
                "Invite people to message you, visit your profile or see your work.",
              ],
            ] as const
          ).map(([icon, title, desc]) => (
            <View key={title} style={s.row}>
              <FilledIcon name={icon} color="#2478f4" size={24} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.text}>{title}</Text>
                <Text style={s.copy}>{desc}</Text>
              </View>
            </View>
          ))}
          <Text style={s.copy}>Free sharing · No paid placement</Text>
          {button("Start", () => go(1))}
        </>
      )}
      {stage === 1 &&
        goals.map((x, i) => (
          <Pressable
            key={x}
            style={s.row}
            onPress={() => {
              pick(x);
              go(2);
            }}
          >
            <FilledIcon
              name={i === 0 ? "eye" : i === 1 ? "chatbubbles" : "people"}
            />
            <Text style={[s.text, { flex: 1 }]}>{x}</Text>
            <ChevronRight color={colors.blue} />
          </Pressable>
        ))}
      {stage === 2 &&
        (list.length ? (
          list.map((x, i) => (
            <Pressable
              key={x.id}
              style={s.row}
              onPress={() => {
                select(x);
                type(x.body || "See my latest post on Brelap");
                go(3);
              }}
            >
              <Thumb item={x} poster={i < 3} active={i === 0} />
              <Text style={[s.text, { flex: 1 }]} numberOfLines={2}>
                {x.body || "Media post"}
              </Text>
              <Text style={{ fontFamily: "JakartaSemi" }}>
                {x.view_count} views
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={{ fontFamily: "JakartaSemi" }}>{message}</Text>
        ))}
      {stage === 3 && (
        <>
          <View style={{ height: 136, overflow: "hidden", borderRadius: 16 }}>
            <Thumb wide active item={post} />
          </View>
          <Text style={s.text}>{goal}</Text>
          <TextInput
            value={copy}
            onChangeText={type}
            multiline
            style={[s.field, { fontFamily: "JakartaSemi" }]}
            maxLength={600}
          />
          <Text style={s.copy}>
            Opens{" "}
            {goal === goals[0]
              ? "your post"
              : goal === goals[1]
                ? "a direct chat with you"
                : "your profile"}{" "}
            in Brelap.
          </Text>
          {button("Share for free", share)}
        </>
      )}
      {stage > 0 && button("Back", () => go(stage - 1), true)}
    </Motion.View>
  );
}
const s = StyleSheet.create({
  panel: { backgroundColor: "white", borderRadius: 22, padding: 14, gap: 12 },
  title: { fontFamily: "JakartaBold", fontSize: 21 },
  copy: {
    fontFamily: "JakartaSemi",
    fontSize: 15,
    lineHeight: 21,
    color: "#526278",
  },
  text: { fontFamily: "JakartaSemi", fontSize: 15, flexShrink: 1 },
  row: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "space-between",
  },
  field: { backgroundColor: "#f2f6fb", borderRadius: 14, padding: 15, gap: 6 },
  button: {
    alignItems: "center",
    borderRadius: 25,
    padding: 15,
    backgroundColor: colors.blue,
  },
});
