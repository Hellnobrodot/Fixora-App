import LottieView from "lottie-react-native";
import { useState, useEffect } from "react";
import { Text, View, TextInput, Alert } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Megaphone, Users, CalendarDays, Wallet } from "lucide-react-native";
import { Page, ui, Btn } from "../components/OrderKit";
import { supabase } from "../supabase";
import { Pressable } from "../components/TouchFeedback";
import { MediaPreview } from "../components/MediaPreview";
export default function Boost() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    [data, set] = useState<any>(),
    [selected, pick] = useState(id || ""),
    [segment, choose] = useState("Everyone"),
    [place, area] = useState(""),
    [daily, budget] = useState(5),
    [duration, days] = useState(3),
    [draft, review] = useState<any>(),
    [busy, wait] = useState(false),
    [version, refresh] = useState(0),
    [q, search] = useState("");
  useEffect(() => {
    supabase.rpc("campaign", { op: "mine" }).then(({ data, error }) => {
      if (error) {
        set({});
        Alert.alert("Unable to load promotions", error.message);
      } else set(data);
    });
  }, [version]);
  const items: any[] = data?.items || [],
    item = items.find((x) => x.id === selected);
  async function create() {
    if (!item || busy) return;
    wait(true);
    try {
      const { data, error } = await supabase.rpc("campaign", {
        op: "create",
        item: item.id,
        segment,
        place,
        duration,
        daily,
      });
      if (error) throw error;
      review(data);
      refresh((n) => n + 1);
    } catch (e: any) {
      Alert.alert("Unable to prepare boost", e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Page title="Boost on Brelap">
      {!data ? (
        <Text>Loading promotions…</Text>
      ) : !item ? (
        <>
          <View style={[ui.card, { padding: 20, gap: 15 }]}>
            <View
              style={{
                backgroundColor: "#e7edff",
                padding: 22,
                alignSelf: "center",
                borderRadius: 40,
              }}
            >
              <LottieView
                autoPlay
                loop
                style={{ width: 130, height: 84 }}
                source={require("../design/lottie/posts.json")}
              />
            </View>
            <Text style={[ui.title, { fontSize: 24, textAlign: "center" }]}>
              Reach more people
            </Text>
            <Text style={ui.meta}>
              Promote a public post, video, product, service, lesson or live
              event. Announcements expire at start time. Live promotions end
              with the stream.
            </Text>
            <Text style={ui.accent}>
              Course revenue · GH₵ {Number(data.earnings).toFixed(2)}
            </Text>
            <Btn
              light
              label={
                data.personalized
                  ? "Personalised ads · On"
                  : "Personalised ads · Off"
              }
              onPress={async () => {
                const { error } = await supabase.rpc("campaign", {
                  op: data.personalized ? "general" : "personalized",
                });
                if (error) Alert.alert("Could not update preferences");
                else refresh((n) => n + 1);
              }}
            />
            <Text style={ui.meta}>
              Optional personalisation uses your profile area, shopping activity
              and lesson progress from the last 30 days. General ads use none of
              these. Advertisers see aggregate results. Private chats are never
              used.
            </Text>
            <TextInput
              style={ui.field}
              placeholder="Search your listings"
              value={q}
              onChangeText={search}
            />
            {!items.length && (
              <Text style={ui.meta}>
                Publish an eligible listing to get started.
              </Text>
            )}
            {items
              .filter((x) =>
                (x.kind + " " + x.title)
                  .toLowerCase()
                  .includes(q.toLowerCase()),
              )
              .map((x) => (
                <Pressable
                  key={x.id}
                  style={[ui.row, { paddingVertical: 9 }]}
                  onPress={() => pick(x.id)}
                >
                  {!!x.cover && (
                    <MediaPreview
                      uri={x.cover}
                      playing={false}
                      style={{ width: 47, height: 47, borderRadius: 10 }}
                    />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={ui.meta}>{x.kind}</Text>
                    <Text style={ui.accent} numberOfLines={2}>
                      {x.title}
                    </Text>
                  </View>
                </Pressable>
              ))}
          </View>
          <Text style={ui.title}>Campaigns</Text>
          {(data.history || []).map((h: any) => (
            <View key={h.id} style={ui.card}>
              <Text style={ui.accent}>{h.title}</Text>
              <Text style={ui.meta}>
                {h.verdict !== "Approved"
                  ? h.verdict
                  : h.activated
                    ? Date.parse(h.activated) + h.days * 86400000 > Date.now()
                      ? "Active"
                      : "Ended"
                    : "Awaiting payment"}{" "}
                · {h.days} days · GH₵ {h.rate * h.days}
              </Text>
              <Text>
                {h.audience} · {h.area || "All areas"}
              </Text>
              <Text>
                {h.reach} people reached · {h.clicks} unique clicks
              </Text>
              {h.decision_note && <Text>{h.decision_note}</Text>}
              {!h.activated && h.verdict === "Approved" && (
                <Btn
                  light
                  label="Review payment"
                  onPress={() => {
                    pick(h.target);
                    review(h);
                  }}
                />
              )}
            </View>
          ))}
        </>
      ) : (
        <>
          <View style={ui.card}>
            <Text style={ui.meta}>{item.kind}</Text>
            <Text style={ui.title}>{item.title}</Text>
            {!!item.cover && (
              <MediaPreview
                uri={item.cover}
                playing={false}
                style={{ height: 155, width: "100%", borderRadius: 18 }}
              />
            )}
            <Text style={ui.meta}>Sponsored · {item.kind}</Text>
            <Btn
              light
              label="All listings and results"
              onPress={() => {
                pick("");
                review(null);
                refresh((n) => n + 1);
              }}
            />
          </View>
          {draft ? (
            <View style={ui.card}>
              <Text style={ui.title}>Campaign · {draft.verdict}</Text>
              <Text>
                {draft.audience} · {draft.area || "All areas"}
              </Text>
              <Text>
                GH₵ {draft.rate} per day × {draft.days} days
              </Text>
              <Text style={ui.title}>
                Total · GH₵ {draft.rate * draft.days}
              </Text>
              <Text style={ui.meta}>
                An owner reviews each promotion. Approval does not start
                delivery. Payment is paused until checkout is available.
              </Text>
              <Btn light label="Change settings" onPress={() => review(null)} />
            </View>
          ) : (
            <View style={ui.card}>
              <View style={ui.row}>
                <Users />
                <Text style={ui.title}>Audience</Text>
              </View>
              <View style={ui.wrap}>
                {["Everyone", "Shoppers", "Learners"].map((x) => (
                  <Btn
                    key={x}
                    label={x}
                    light={segment !== x}
                    onPress={() => choose(x)}
                  />
                ))}
              </View>
              <Text style={ui.meta}>
                Shoppers viewed products and learners studied a course in the
                last 30 days. Brelap ranks eligible ads by recent interests,
                click rate and budget.
              </Text>
              <TextInput
                style={ui.field}
                maxLength={70}
                placeholder="City or area · optional"
                value={place}
                onChangeText={area}
              />
              <View style={ui.row}>
                <CalendarDays />
                <Text style={ui.title}>Duration in days</Text>
              </View>
              <View style={ui.wrap}>
                {[1, 3, 7, 14].map((x) => (
                  <Btn
                    key={x}
                    label={String(x)}
                    light={duration !== x}
                    onPress={() => days(x)}
                  />
                ))}
              </View>
              <View style={ui.row}>
                <Wallet />
                <Text style={ui.title}>Daily budget</Text>
              </View>
              <View style={ui.wrap}>
                {[5, 10, 25, 50].map((x) => (
                  <Btn
                    key={x}
                    label={"GH₵ " + x}
                    light={daily !== x}
                    onPress={() => budget(x)}
                  />
                ))}
              </View>
              <Text style={ui.accent}>Advertising rules</Text>
              <Text style={ui.meta}>
                Use accurate prices and media you own. No scams, illegal goods,
                impersonation, unsafe services or deceptive claims. Edits
                require another review. Approved, paid placements are labelled
                Sponsored. Reach is not guaranteed.
              </Text>
              <Btn
                disabled={busy}
                label={"Submit for review · GH₵ " + daily * duration}
                onPress={create}
              />
            </View>
          )}
        </>
      )}
    </Page>
  );
}
