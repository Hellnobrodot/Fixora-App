import { CardBackdrop } from "./CardBackdrop";
import {Btn} from "./OrderKit"
import { Thumb } from "./StudioMedia";
import { StudioArt } from "./StudioArt";
import { FilledIcon } from "./FilledIcon";
import { useState, useEffect } from "react";
import { View, Text, TextInput, Share, StyleSheet, Alert } from "react-native";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { read, save } from "../data/device";
import { useRouter } from "expo-router";
import Motion, { FadeInDown } from "react-native-reanimated";
import { CheckCircle, ChevronRight, Share2 } from "./StudioIcons";
type Plan = {
  id: string;
  goal: string;
  copy: string;
  at: string;
  views: number;
  likes: number;
};
const goals = ["More post views", "More conversations", "More profile visits"];
export function Promote() {
  const uid = useAuth().session?.user.id;
  const router = useRouter();
  const [list, load] = useState<any[]>([]),
    [post, select] = useState<any>(),
    [goal, pick] = useState(goals[0]),
    [stage, go] = useState(0),
    [copy, type] = useState(""),
    [plans, set] = useState<Plan[]>(() => read<Plan[]>("shares") || []),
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
        load(data || []);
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
        const next = [
          {
            id: post.id,
            goal,
            copy,
            at: new Date().toISOString(),
            views: +post.view_count,
            likes: +post.like_count,
          },
          ...plans,
        ].slice(0, 50);
        save("shares", next);
        set(next);
        go(4);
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
    ><CardBackdrop radius={22} pattern="glass" strength={0.29} />
      {stage === 0 && (
        <View
          style={{
            alignItems: "center",
            backgroundColor: "#e9f1ff",
            padding: 16,
            borderRadius: 15,
          }}
        >
          <StudioArt name="manage" size={213} />
          <Btn label="Paid boosts and results" onPress={()=>router.push("/boost" as never)}/>
        </View>
      )}
      <Text style={s.title}>
        {
          [
            "Promote a post",
            "Choose a goal",
            "Choose a post",
            "Review and share",
            "Share history",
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
              [
                "stats-chart",
                "Track your results",
                "Compare views and likes in Share history.",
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
          {button("Share history", () => go(4), true)}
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
                type(x.body || "See my latest post on Fixora");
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
          <View style={{ height: 186, overflow: "hidden", borderRadius: 16 }}>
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
            in Fixora.
          </Text>
          {button("Share for free", share)}
        </>
      )}
      {stage === 4 && (
        <>
          <Text style={s.copy}>
            On this device · Changes since opening the share sheet include
            traffic from all sources.
          </Text>
          {!plans.length && (
            <Text style={{ fontFamily: "JakartaSemi" }}>
              No shares recorded yet.
            </Text>
          )}
          {plans.map((p, i) => {
            const x = list.find((y) => y.id === p.id);
            return (
              <Pressable
                disabled={!x}
                key={p.at}
                onPress={() =>
                  router.push(("/community?post=" + p.id) as never)
                }
                style={s.field}
              >
                <Text style={s.text}>{p.goal}</Text>
                <Text numberOfLines={2}>{p.copy}</Text>
                <Text style={s.copy}>
                  {new Date(p.at).toLocaleDateString()} ·{" "}
                  {x
                    ? +x.view_count -
                      p.views +
                      " new views · " +
                      (+x.like_count - p.likes) +
                      " net likes"
                    : "Post unavailable"}
                </Text>
              </Pressable>
            );
          })}
        </>
      )}
      {stage > 0 &&
        button(
          stage === 4 ? "Back to Promote" : "Back",
          () => go(stage === 4 ? 0 : stage - 1),
          true,
        )}
    </Motion.View>
  );
}
const s = StyleSheet.create({
  panel: { backgroundColor: "white", borderRadius: 22, padding: 18, gap: 18 },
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
    paddingVertical: 12,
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
