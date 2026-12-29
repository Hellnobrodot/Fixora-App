import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Page, ui, Btn } from "../components/OrderKit";
import { Art } from "../components/Offers";
import { Pressable } from "../components/TouchFeedback";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
export default function Learn() {
  const [saved, store, loaded, uid] = useCachedRows<any>("academy-v2"),
    [guest, show] = useState<any[]>(),
    rows = uid ? saved : guest || [],
    cached = uid ? loaded : !!guest,
    set = uid ? store : show,
    [tab, select] = useState("All"),
    [error, warn] = useState(false),
    router = useRouter();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      supabase
        .from("tutorials")
        .select(
          "id,title,price,kind,starts_at,author:profiles!tutorials_author_id_fkey(full_name)",
        )
        .eq("is_published", true)
        .order("starts_at", { nullsFirst: false })
        .then(({ data, error }) => {
          if (active) {
            warn(!!error);
            if (data) set(data);
          }
        });
      return () => {
        active = false;
      };
    }, [set]),
  );
  return (
    <Page
      title="Learn"
      items={[
        "All",
        "Tutorials",
        "Classes",
        "Upcoming",
        "Board repair",
        "Software",
      ]}
      value={tab}
      set={select}
    >
      {(key) => {
        const list = rows.filter(
          (x) =>
            key === "All" ||
            (key === "Board repair" && /board|schematic/i.test(x.title)) ||
            (key === "Software" &&
              /Windows|app|Android|backup|back up/i.test(x.title)) ||
            key === x.kind + "s" ||
            (key === "Upcoming" && Date.parse(x.starts_at) > Date.now()),
        );
        return (
          <>
            <Btn
              light
              label="My learning"
              onPress={() => router.push("/profile/learning")}
            />
            {error && (
              <Text style={ui.meta}>
                Unable to refresh. Reopen Learn to retry.
              </Text>
            )}
            {!list.length && (
              <Text style={ui.meta}>
                {cached ? "No sessions here yet." : "Loading sessions…"}
              </Text>
            )}
            {list.map((x) => (
              <Pressable
                key={x.id}
                style={ui.card}
                onPress={() => router.push(("/lesson?id=" + x.id) as never)}
              >
                <Art cover title={x.title} />
                <Text style={ui.meta}>
                  {x.kind} ·{" "}
                  {Date.parse(x.starts_at) > Date.now()
                    ? new Date(x.starts_at).toLocaleString()
                    : "On demand"}
                </Text>
                <Text style={ui.title}>{x.title}</Text>
                <View style={ui.row}>
                  <Text style={[ui.meta, { flex: 1 }]}>
                    {x.author?.full_name || "Fixora Academy"}
                  </Text>
                  <Ionicons
                    name={+x.price ? "lock-closed" : "play-circle"}
                    size={17}
                  />
                  <Text style={ui.accent}>
                    {+x.price ? "GH₵ " + x.price : "Free"}
                  </Text>
                </View>
              </Pressable>
            ))}
          </>
        );
      }}
    </Page>
  );
}
