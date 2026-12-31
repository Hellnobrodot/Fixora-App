import {ContentSkeleton} from "../components/ContentSkeleton";
import { useEffect, useState } from "react";
import { View, Text, TextInput, ScrollView, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import Storage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { CourseCard, useAcademy, Cover } from "../components/Academy";
import { ui, OrderPager, FilterRail, useSwipe } from "../components/OrderKit";
import { Pressable } from "../components/TouchFeedback";
import { supabase } from "../supabase";
export default function Learn() {
  const { width, height } = useWindowDimensions();
  const { rows, ready, error, uid } = useAcademy(),
    router = useRouter(),
    [tab, pick] = useState("All courses"),
    [q, type] = useState(""),
    [welcome, set] = useState<boolean>(),
    [author, allow] = useState(false);
  const swipe = useSwipe(
    [
      "All courses",
      "Courses",
      "Classes",
      "Upcoming",
      "Board repair",
      "Software",
    ],
    tab,
    pick,
  );
  useEffect(() => {
    Storage.getItem("academy-intro")
      .then((v) => set(!v))
      .catch(() => set(false));
  }, []);
  useEffect(() => {
    let live = true;
    allow(false);
    if (uid)
      supabase.rpc("can_teach").then(({ data }) => {
        if (live) allow(!!data);
      });
    return () => {
      live = false;
    };
  }, [uid]);
  if (welcome === undefined)
    return <View style={{ flex: 1, backgroundColor: "white" }} />;
  if (welcome)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          padding: 26,
          alignItems: "center",
          backgroundColor: "#225aff",
        }}
      >
        <Svg
          style={{ position: "absolute", top: 0, left: 0 }}
          width={width}
          height={height}
          pointerEvents="none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="blue" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0" stopColor="#264aff" />
              <Stop offset="40%" stopColor="#337aff" />
              <Stop offset="77%" stopColor="#fff" />
            </LinearGradient>
          </Defs>
          <Rect width={100} height={100} fill="url(#blue)" />
        </Svg>
        <Pressable
          style={{ alignSelf: "flex-start" }}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" color="white" size={26} />
        </Pressable>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Ionicons name="school" size={90} color="white" />
          <Text
            style={{ color: "white", fontFamily: "JakartaBold", fontSize: 29 }}
          >
            Brelap Academy
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            gap: 24,
            width: "100%",
          }}
        >
          <Text
            style={{
              fontSize: 28,
              fontFamily: "JakartaBold",
              textAlign: "center",
            }}
          >
            Learn new skills.{"\n"}Build your business.
          </Text>
          <Pressable
            style={{
              backgroundColor: "#2563fa",
              borderRadius: 14,
              padding: 17,
            }}
            onPress={() => {
              set(false);
              void Storage.setItem("academy-intro", "1");
            }}
          >
            <Text
              style={{
                color: "white",
                textAlign: "center",
                fontFamily: "JakartaBold",
              }}
            >
              Start learning today
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={{ padding: 16, gap: 13 }}>
        <View style={ui.row}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} />
          </Pressable>
          <Text style={{ flex: 1, fontSize: 25, fontFamily: "JakartaBold" }}>
            Learn<Text style={{ color: "#297cff" }}>.</Text>
          </Text>
          {author && (
            <Pressable
              onPress={() => router.push("/teach" as never)}
              style={[
                ui.row,
                { backgroundColor: "#edf4ff", padding: 9, borderRadius: 16 },
              ]}
            >
              <Ionicons name="add" size={19} />
              <Text style={ui.accent}>Create</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityLabel="My learning"
            onPress={() => router.push("/profile/learning")}
          >
            <Ionicons name="bookmark-outline" size={23} />
          </Pressable>
        </View>
        <View
          style={[
            ui.row,
            {
              backgroundColor: "#f4f5f7",
              paddingHorizontal: 12,
              borderRadius: 13,
            },
          ]}
        >
          <Ionicons name="search" size={18} />
          <TextInput
            value={q}
            onChangeText={type}
            placeholder="Search courses and classes"
            style={{ flex: 1, height: 44 }}
          />
        </View>
        <FilterRail swipe={swipe} />
      </View>
      <OrderPager swipe={swipe}>
        {(key) => {
          const matches = rows.filter(
            (x) =>
              (x.title + " " + (x.author?.full_name || ""))
                .toLowerCase()
                .includes(q.toLowerCase()) &&
              (key === "All courses" ||
                (key === "Courses" && x.kind !== "Class") ||
                (key === "Classes" && x.kind === "Class") ||
                (key === "Upcoming" && Date.parse(x.starts_at) > Date.now()) ||
                (key === "Software" &&
                  /Windows|backup|Android|app/i.test(x.title)) ||
                (key === "Board repair" && /board|schematic/i.test(x.title))),
          );
          const hero = matches.find((x) => x.kind !== "Class"),
            featured = key === "All courses" && !q && hero;
          return (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingBottom: 70,
                gap: 16,
              }}
            >
              {featured && (
                <Pressable
                  onPress={() =>
                    router.push(("/lesson?id=" + hero.id) as never)
                  }
                  style={{
                    borderRadius: 21,
                    backgroundColor: "#10111b",
                    overflow: "hidden",
                    height: 190,
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{ position: "absolute", width: "72%", right: -35 }}
                  >
                    <Cover item={hero} />
                  </View>
                  <Svg
                    width="100%"
                    height="100%"
                    style={{ position: "absolute" }}
                  >
                    <Defs>
                      <LinearGradient id="shade">
                        <Stop offset="0" stopColor="#10111b" />
                        <Stop
                          offset=".42"
                          stopColor="#10111b"
                          stopOpacity={0.92}
                        />
                        <Stop offset=".9" stopColor="#10111b" stopOpacity={0} />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#shade)" />
                  </Svg>
                  <View style={{ padding: 15, gap: 10, width: "65%" }}>
                    <Text style={{ color: "#eee", fontSize: 12 }}>
                      Featured course
                    </Text>
                    <Text
                      numberOfLines={3}
                      style={{
                        fontFamily: "JakartaBold",
                        color: "white",
                        fontSize: 19,
                      }}
                    >
                      {hero.title}
                    </Text>
                    <Text
                      style={{
                        backgroundColor: "white",
                        borderRadius: 14,
                        padding: 8,
                        alignSelf: "flex-start",
                        fontFamily: "JakartaSemi",
                      }}
                    >
                      {" "}
                      Details ›{" "}
                    </Text>
                  </View>
                </Pressable>
              )}
              <Text style={ui.title}>
                {q
                  ? "Search results"
                  : key === "All courses"
                    ? "Courses and classes"
                    : key}
              </Text>
              {error && <Text>Couldn’t refresh the catalogue.</Text>}
              {!matches.length && !error && (ready ? <Text style={ui.meta}>No matches yet.</Text> : <ContentSkeleton kind="grid" count={1}/>)}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  rowGap: 12,
                }}
              >
                {matches.map((x) => (
                  <CourseCard item={x} key={x.id} />
                ))}
              </View>
            </ScrollView>
          );
        }}
      </OrderPager>
    </SafeAreaView>
  );
}
