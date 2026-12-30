import { CardBackdrop } from "../components/CardBackdrop";
import { useState, useEffect } from "react";
import { Text, View, TextInput, Alert } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Megaphone, Users, CalendarDays, Wallet } from "lucide-react-native";
import { Page, ui, Btn } from "../components/OrderKit";
import { Paystack } from "../components/Paystack";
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
      if (error) Alert.alert("Unable to load promotions", error.message);
      else set(data);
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
    <Page title="Boost on Fixora">
      {!data ? (
        <Text>Loading promotions…</Text>
      ) : !item ? (
        <>
          <View style={[ui.card, { padding: 20, gap: 15 }]}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
            <View
              style={{
                backgroundColor: "#e7edff",
                padding: 22,
                alignSelf: "center",
                borderRadius: 40,
              }}
            >
              <Megaphone color="#246af5" size={50} />
            </View>
            <Text style={[ui.title, { fontSize: 24, textAlign: "center" }]}>
              Reach more people
            </Text>
            <Text style={ui.meta}>
              Choose a public post, product, course or class. Sponsored cards
              appear on Home for your selected audience.
            </Text>
            <Text style={ui.accent}>
              Course revenue · GH₵ {Number(data.earnings).toFixed(2)}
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
            <View key={h.id} style={ui.card}><CardBackdrop radius={20} pattern="silk" strength={0.29} />
              <Text style={ui.accent}>{h.title}</Text>
              <Text style={ui.meta}>
                {h.activated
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
              {!h.activated && (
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
          <View style={ui.card}><CardBackdrop radius={20} pattern="orbit" strength={0.29} />
            <Text style={ui.meta}>{item.kind}</Text>
            <Text style={ui.title}>{item.title}</Text>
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
            <View style={ui.card}><CardBackdrop radius={20} pattern="ribbon" strength={0.18} />
              <Text style={ui.title}>Review boost</Text>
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
                Starts after verified live payment. Test payments do not run
                ads. Reach and sales are not guaranteed.
              </Text>
              <Paystack
                key={draft.id}
                caption="Boost payment"
                order={draft.id}
                total={draft.rate * draft.days}
                onPaid={() => {
                  review(null);
                  pick("");
                  refresh((v) => v + 1);
                }}
              />
              <Btn light label="Change settings" onPress={() => review(null)} />
            </View>
          ) : (
            <View style={ui.card}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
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
                last 30 days. Fixora ranks eligible ads by recent interests,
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
              <Btn
                disabled={busy}
                label={"Review boost · GH₵ " + daily * duration}
                onPress={create}
              />
            </View>
          )}
        </>
      )}
    </Page>
  );
}
