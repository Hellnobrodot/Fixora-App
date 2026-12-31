import { useState, useMemo, useEffect } from "react";
import {
  Text,
  View,
  Modal,
  StyleSheet,
  TextInput,
  FlatList,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import A, { SlideInRight, SlideInLeft } from "react-native-reanimated";
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Search,
  Check,
  XCircle,
} from "lucide-react-native";
import { colors } from "../constants/theme";
import { Pressable, ScrollView } from "./TouchFeedback";
import { supabase } from "../supabase";
const ages = ["18-24", "25-34", "35-44", "45-54", "55+"];
const topics = [
  "Education",
  "Vehicles & Transportation",
  "Beauty & Personal Care",
  "Tech & Electronics",
  "Repairs",
  "Appliances",
  "Travel",
  "Household Products",
  "Pets",
  "Apps",
  "Home Improvement",
  "Apparel & Accessories",
  "News & Entertainment",
  "Business Services",
  "Games",
  "Life Services",
  "Food & Beverage",
  "Sports & Outdoors",
  "E-commerce",
  "Courses & Classes",
];
export type Audience = {
  name: string;
  ages: string[];
  gender: string;
  places: string[];
  topics: string[];
};
export const everyone: Audience = {
  name: "",
  ages: [],
  gender: "All",
  places: [],
  topics: [],
};
const titles = [
  "Edit audience",
  "Locations",
  "Gender & age",
  "Interest",
  "Search",
];
function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}
function LocationSearch({
  places,
  set,
}: {
  places: string[];
  set: (v: string[]) => void;
}) {
  const [q, search] = useState("");
  const countries = useMemo(
    () =>
      new Set<string>(
        Object.values(require("../assets/nations.json")).map((c: any) => c[0]),
      ),
    [],
  );
  const towns = useMemo(
    () =>
      Array.from(
        new Set<string>([
          ...countries,
          ...require("../assets/ghana-places.json").map((c: any) => c[0]),
          "Greater Accra",
          "Ashanti",
          "Eastern",
          "Upper West",
          "Upper East",
          "Western North",
          "Bono",
          "Bono East",
          "Ahafo",
          "Oti",
          "Savannah",
          "North East",
          "Central",
          "Northern",
          "Volta",
          "Western",
        ]),
      ),
    [],
  );
  const data = useMemo(
    () =>
      q.trim()
        ? towns
            .filter((t) => t.toLowerCase().includes(q.toLowerCase().trim()))
            .slice(0, 120)
        : [...countries].sort(),
    [q],
  );
  return (
    <>
      <View style={[s.row, s.input]}>
        <Search size={17} />
        <TextInput
          autoFocus
          placeholder="Search cities, regions and countries"
          style={[s.text, { flex: 1 }]}
          value={q}
          onChangeText={search}
        />
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={data}
        keyExtractor={(x) => x}
        ListEmptyComponent={<Text style={s.grey}>No matching locations</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={s.row}
            onPress={() => {
              const next = toggle(places, item);
              if (next.length > 20)
                return Alert.alert("Choose up to 20 locations");
              set(next);
            }}
          >
            <View style={[s.dot, places.includes(item) && s.on]}>
              <Check color="white" size={13} />
            </View>
            <View>
              <Text style={s.text}>{item}</Text>
              <Text style={s.grey}>
                {countries.has(item) ? "Country" : "Ghana · Town or region"}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </>
  );
}
export function useAudienceSize(v: Audience, skip = false) {
  const [size, update] = useState<string>();
  const key = JSON.stringify({ ...v, name: "" });
  useEffect(() => {
    let active = true;
    update(undefined);
    if (skip) return;
    const timer = setTimeout(() => {
      void supabase
        .rpc("promotion_size", { filters: JSON.parse(key) })
        .then(({ data }) => {
          if (active) update(data || "—");
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, skip]);
  return size;
}
export function AudienceEditor({
  value,
  save,
  close,
  personal = false,
}: {
  value: Audience;
  save: (x: Audience) => void;
  close: () => void;
  personal?: boolean;
}) {
  const [v, set] = useState(value),
    [page, move] = useState(0),
    [snap, remember] = useState(value),
    [locations, backup] = useState<string[]>([]),
    [discard, confirm] = useState(false),
    [back, reverse] = useState(false),
    [busy, wait] = useState(false);
  const insets = useSafeAreaInsets();
  const go = (n: number) => {
    reverse(n < page);
    move(n);
  };
  const estimate = useAudienceSize(v, personal);
  const limited =
    v.places.length +
    v.ages.length +
    v.topics.length +
    Number(v.gender !== "All");
  function cancel() {
    confirm(false);
    if (!page) return close();
    if (page === 4) {
      set({ ...v, places: locations });
      go(1);
    } else {
      set(snap);
      go(0);
    }
  }
  function leave() {
    if (
      page === 4
        ? JSON.stringify(v.places) !== JSON.stringify(locations)
        : JSON.stringify(v) !== JSON.stringify(page ? snap : value)
    )
      confirm(true);
    else cancel();
  }
  async function done() {
    if (page) return go(page === 4 ? 1 : 0);
    if (personal) {
      wait(true);
      const { error } = await supabase.rpc("ad_preferences", {
        details: {
          age: v.ages[0] || "All",
          gender: v.gender,
          topics: v.topics,
        },
      });
      wait(false);
      if (error) return Alert.alert("Could not save preferences");
    }
    save(v);
  }
  return (
    <Modal
      transparent
      animationType="slide"
      onRequestClose={() => (discard ? confirm(false) : leave())}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#0006",
        }}
      >
        <View
          style={{
            height: "90%",
            overflow: "hidden",
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            backgroundColor: "white",
            paddingBottom: Math.max(14, insets.bottom),
          }}
        >
          <A.View
            key={page}
            entering={(back ? SlideInLeft : SlideInRight).duration(210)}
            style={{ flex: 1 }}
          >
            <View
              style={[
                s.row,
                {
                  borderBottomWidth: 0.5,
                  borderColor: "#ddd",
                  paddingHorizontal: 16,
                },
              ]}
            >
              <Pressable style={{ width: 60 }} onPress={leave}>
                {page && page !== 4 ? (
                  <Text style={s.medium}>Cancel</Text>
                ) : (
                  <ChevronLeft />
                )}
              </Pressable>
              <Text style={[s.title, { flex: 1, textAlign: "center" }]}>
                {personal && !page ? "My ad preferences" : titles[page]}
              </Text>
              <Pressable
                style={{ width: 60, alignItems: "flex-end" }}
                onPress={() =>
                  Alert.alert(
                    "Audience privacy",
                    "Only members who opt in can match personal filters. Age, gender and interests are optional and self-reported. We don’t infer them from photos or chats.",
                  )
                }
              >
                <HelpCircle size={22} />
              </Pressable>
            </View>
            {page === 4 ? (
              <View style={{ flex: 1, padding: 16 }}>
                <LocationSearch
                  places={v.places}
                  set={(places) => set({ ...v, places })}
                />
              </View>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled">
                {!page && (
                  <Text
                    style={[
                      s.grey,
                      {
                        backgroundColor: "#f3f3f3",
                        padding: 14,
                        color: "#303030",
                      },
                    ]}
                  >
                    {personal
                      ? "Share only what you want used for personalised ads. Choose All and clear interests to remove your selections."
                      : "Custom targeting uses optional member preferences. Age targeting is available for adults only."}
                  </Text>
                )}
                {!personal && (
                  <View
                    style={{
                      alignItems: "center",
                      gap: 6,
                      padding: 22,
                      borderBottomWidth: 0.5,
                      borderColor: "#ccc",
                    }}
                  >
                    <Text style={{ fontFamily: "JakartaSemi", fontSize: 21 }}>
                      {estimate || "…"}
                    </Text>
                    <Text style={s.grey}>
                      {estimate === "—"
                        ? "Audience too small to estimate"
                        : "Estimated audience"}
                    </Text>
                    <View
                      style={{
                        height: 3,
                        width: "62%",
                        backgroundColor: "#eee",
                      }}
                    >
                      <View
                        style={{
                          backgroundColor: colors.blue,
                          width: limited ? "45%" : "100%",
                          height: 3,
                        }}
                      />
                    </View>
                    <Text style={s.medium}>
                      {limited ? "Filtered" : "Wide"}
                    </Text>
                  </View>
                )}
                <View style={{ padding: 16, gap: 12 }}>
                  {page === 0 && (
                    <>
                      {!personal && (
                        <>
                          <Text style={s.medium}>Choose an audience name</Text>
                          <TextInput
                            style={s.input}
                            placeholder="Audience name"
                            maxLength={50}
                            value={v.name}
                            onChangeText={(name) => set({ ...v, name })}
                          />
                        </>
                      )}
                      <Text style={s.medium}>
                        {personal
                          ? "Optional preferences"
                          : "Select your target audience"}
                      </Text>
                      {(personal ? [2, 3] : [1, 2, 3]).map((n) => (
                        <Pressable
                          key={n}
                          style={s.row}
                          onPress={() => {
                            remember(v);
                            go(n);
                          }}
                        >
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={s.text}>{titles[n]}</Text>
                            <Text numberOfLines={2} style={s.grey}>
                              {(n === 1
                                ? v.places.join(", ")
                                : n === 2
                                  ? (v.ages.join(", ") || "All") +
                                    " | " +
                                    v.gender
                                  : v.topics.join(", ")) || "None selected"}
                            </Text>
                          </View>
                          <Text style={s.medium}>Edit</Text>
                          <ChevronRight size={17} />
                        </Pressable>
                      ))}
                    </>
                  )}
                  {page === 1 && (
                    <>
                      <Pressable
                        style={[s.row, s.input]}
                        onPress={() => {
                          backup(v.places);
                          go(4);
                        }}
                      >
                        <Search size={17} />
                        <Text style={s.grey}>
                          Search cities, regions and countries
                        </Text>
                      </Pressable>
                      <Text style={s.grey}>
                        Matches the area members have set on their profile.
                        Choose the locations where you can sell or provide
                        services.
                      </Text>
                      <Text style={s.grey}>
                        Selected locations ({v.places.length}/20)
                      </Text>
                      {v.places.map((t) => (
                        <Pressable
                          style={s.row}
                          key={t}
                          onPress={() =>
                            set({ ...v, places: toggle(v.places, t) })
                          }
                        >
                          <Text style={[s.medium, { flex: 1 }]}>{t}</Text>
                          <XCircle color="#999" size={18} />
                        </Pressable>
                      ))}
                    </>
                  )}
                  {page === 2 &&
                    [
                      ["All", ...ages],
                      ["All", "Female", "Male"],
                    ].map((group, i) => (
                      <View
                        key={i}
                        style={{
                          gap: 20,
                          paddingVertical: 18,
                          borderBottomWidth: 0.5,
                          borderColor: "#ccc",
                        }}
                      >
                        <Text style={s.medium}>{i ? "Gender" : "Age"}</Text>
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 9,
                            flexWrap: "wrap",
                          }}
                        >
                          {group.map((t) => {
                            const selected = i
                              ? v.gender === t
                              : t === "All"
                                ? !v.ages.length
                                : v.ages.includes(t);
                            return (
                              <Pressable
                                key={t}
                                style={[s.chip, selected && s.on]}
                                onPress={() =>
                                  set(
                                    i
                                      ? { ...v, gender: t }
                                      : {
                                          ...v,
                                          ages:
                                            t === "All"
                                              ? []
                                              : personal
                                                ? [t]
                                                : toggle(v.ages, t),
                                        },
                                  )
                                }
                              >
                                <Text
                                  style={[
                                    s.text,
                                    selected && { color: "white" },
                                  ]}
                                >
                                  {t}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                  {page === 3 &&
                    topics.map((t) => (
                      <Pressable
                        key={t}
                        style={[s.row, { paddingVertical: 8 }]}
                        onPress={() =>
                          set({ ...v, topics: toggle(v.topics, t) })
                        }
                      >
                        <Text style={[s.text, { flex: 1 }]}>{t}</Text>
                        <View style={[s.dot, v.topics.includes(t) && s.on]}>
                          <Check color="white" size={13} />
                        </View>
                      </Pressable>
                    ))}
                </View>
              </ScrollView>
            )}
            <Pressable
              disabled={busy || (!personal && !page && !v.name.trim())}
              style={[
                s.save,
                {
                  opacity:
                    busy || (!personal && !page && !v.name.trim()) ? 0.45 : 1,
                },
              ]}
              onPress={done}
            >
              <Text style={[s.medium, { color: "white" }]}>
                {page === 4
                  ? "Select (" + v.places.length + "/20)"
                  : busy
                    ? "Saving…"
                    : "Save"}
              </Text>
            </Pressable>
          </A.View>
        </View>
        {discard && (
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: "#0007",
                alignItems: "center",
                justifyContent: "center",
              },
            ]}
          >
            <View
              style={{
                backgroundColor: "white",
                padding: 20,
                width: "78%",
                borderRadius: 16,
                gap: 16,
              }}
            >
              <Text style={[s.title, { textAlign: "center" }]}>
                {page ? "Discard changes?" : "Discard this group?"}
              </Text>
              <Text style={[s.grey, { textAlign: "center" }]}>
                If you exit now, your unsaved changes will be lost.
              </Text>
              <Text
                onPress={cancel}
                style={[s.medium, { textAlign: "center", padding: 8 }]}
              >
                Discard
              </Text>
              <Text
                onPress={() => confirm(false)}
                style={[s.grey, { textAlign: "center", padding: 8 }]}
              >
                Cancel
              </Text>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 16, fontFamily: "JakartaBold" },
  medium: { fontFamily: "JakartaSemi", fontSize: 14 },
  text: { fontFamily: "Jakarta", fontSize: 14, color: "#171717" },
  grey: {
    fontFamily: "Jakarta",
    fontSize: 13,
    lineHeight: 19,
    color: "#717171",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
  },
  input: {
    backgroundColor: "#f3f3f3",
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 42,
    fontFamily: "Jakarta",
    fontSize: 14,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ccc",
    justifyContent: "center",
    alignItems: "center",
  },
  chip: {
    borderWidth: 0.5,
    borderColor: "#ddd",
    borderRadius: 3,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  on: { backgroundColor: colors.blue, borderColor: colors.blue },
  save: {
    backgroundColor: colors.blue,
    borderRadius: 28,
    marginHorizontal: 16,
    padding: 14,
    alignItems: "center",
  },
});
