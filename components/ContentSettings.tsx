import {Switch} from "./GlassSwitch";
import React, { useState } from "react";
import {
  Text,
  View,
  TextInput,

  useWindowDimensions,
  BackHandler,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  usePreferences,
  changePreference as put,
} from "../data/localPreferences";
import { Action, Screen, Row, blue, muted } from "./SecurityCenter";
import { ScrollView } from "./TouchFeedback";
const names = [
  "Content preferences",
  "Filter keywords",
  "Restricted Mode",
  "STEM feed",
  "Manage topics",
  "Refresh your feed",
  "Muted accounts",
];
export function ContentSettings() {
  const p = usePreferences(),
    router = useRouter(),
    [step, set] = useState(0),
    [term, input] = useState(""),
    [slide, show] = useState(0),
    width = useWindowDimensions().width - 32;
  const active = p.discovery > Date.now();
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!step) return false;
      set(0);
      return true;
    });
    return () => sub.remove();
  }, [step]);
  const toggle = (label: string, on: boolean, press: () => void) => (
    <View
      key={label}
      style={{
        backgroundColor: "white",
        padding: 16,
        borderRadius: 12,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      <Text style={{ flex: 1, fontWeight: "600", fontSize: 16 }}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={on}
        onValueChange={press}
        trackColor={{ true: blue }}
      />
    </View>
  );
  return (
    <Screen
      key={step}
      title={step === 5 ? "" : names[step]}
      back={() => (step ? set(0) : router.back())}
      foot={
        step === 5 ? (
          <>
            <Action
              label={active ? "Stop refresh" : "Start"}
              press={() => {
                put("discovery", active ? 0 : Date.now() + 86400000);
                router.back();
              }}
            />
            <Text
              style={{ color: muted, textAlign: "center", marginBottom: 14 }}
            >
              You can stop the refresh at any time
            </Text>
          </>
        ) : null
      }
    >
      {!step && (
        <View style={{ borderRadius: 12, backgroundColor: "white" }}>
          {names.slice(1).map((n, i) => (
            <Row
              key={n}
              title={i === 4 ? "Refresh your For You feed" : n}
              status={
                [
                  String(p.words.length),
                  p.restricted ? "On" : "Off",
                  p.stem ? "On" : "Off",
                  "",
                  active ? "On" : "",
                  "",
                ][i]
              }
              press={() => set(i + 1)}
            />
          ))}
        </View>
      )}
      {step === 1 && (
        <>
          <TextInput
            style={{ backgroundColor: "white", borderRadius: 12, padding: 16 }}
            placeholder="Hide posts containing…"
            maxLength={60}
            value={term}
            onChangeText={input}
          />
          <Action
            label="Add keyword"
            press={() => {
              const v = term.trim().toLowerCase();
              if (v && !p.words.includes(v)) put("words", [...p.words, v]);
              input("");
            }}
          />
          {p.words.map((w) => (
            <Row
              key={w}
              title={w}
              trash
              press={() =>
                put(
                  "words",
                  p.words.filter((x) => x !== w),
                )
              }
            />
          ))}
        </>
      )}
      {step === 2 && (
        <>
          {toggle(names[2], p.restricted, () =>
            put("restricted", !p.restricted),
          )}
          <Text>
            Filters common adult, gambling and violent words in feed text on
            this device. Images and videos aren’t screened.
          </Text>
        </>
      )}
      {step === 3 && (
        <>
          {toggle(names[3], p.stem, () => put("stem", !p.stem))}
          <Text>
            Give science, technology, engineering and maths posts more weight in
            For You.
          </Text>
        </>
      )}
      {step === 4 && (
        <>
          <Text>Show more posts mentioning these topics.</Text>
          {[
            "Repair",
            "Design",
            "Photography",
            "Business",
            "Gaming",
            "Software",
            "Electronics",
          ].map((t) =>
            toggle(t, p.topics.includes(t), () =>
              put(
                "topics",
                p.topics.includes(t)
                  ? p.topics.filter((v) => v !== t)
                  : [...p.topics, t],
              ),
            ),
          )}
        </>
      )}
      {step === 6 &&
        (!Object.keys(p.silenced).length ? (
          <Text>No muted accounts</Text>
        ) : (
          Object.entries(p.silenced).map(([id, name]) => (
            <Row
              key={id}
              title={name}
              status="Unmute"
              press={() => {
                const copy = { ...p.silenced };
                delete copy[id];
                put("silenced", copy);
              }}
            />
          ))
        ))}
      {step === 5 && (
        <>
          <View style={{ height: 200 }}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                show(Math.round(e.nativeEvent.contentOffset.x / width))
              }
            >
              {["refresh", "heart", "people"].map((name, i) => (
                <View key={i} style={{ width, alignItems: "center" }}>
                  <View
                    style={{
                      backgroundColor: "#acc8f1",
                      height: 200,
                      width: 180,
                      borderRadius: 22,
                      padding: 16,
                      alignItems: "flex-end",
                      justifyContent: "flex-end",
                      gap: 9,
                    }}
                  >
                    <Ionicons name={name as any} color="white" size={36} />
                    <Ionicons
                      name="chatbubble-ellipses"
                      color="white"
                      size={19}
                    />
                    <Ionicons name="bookmark" color="white" size={19} />
                    <View
                      style={{
                        backgroundColor: "#ffffff80",
                        width: 109,
                        height: 9,
                        borderRadius: 10,
                        alignSelf: "flex-start",
                      }}
                    />
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
          <View
            style={{ flexDirection: "row", justifyContent: "center", gap: 7 }}
          >
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 5,
                  backgroundColor: i === slide ? "black" : "#bbb",
                }}
              />
            ))}
          </View>
          <Text
            style={{ fontWeight: "800", fontSize: 24, textAlign: "center" }}
          >
            Refresh your feed
          </Text>
          {[
            "For 24 hours, we’ll give popular posts more space in For You.",
            "Likes, comments and shares help shape your recommendations.",
            "Your interests stay saved. Your usual ranking returns automatically.",
          ].map((x, i) => (
            <View
              key={i}
              style={{ flexDirection: "row", gap: 14, paddingHorizontal: 12 }}
            >
              <Text
                style={{
                  backgroundColor: "#e7e7ea",
                  borderRadius: 18,
                  padding: 9,
                  alignSelf: "flex-start",
                }}
              >
                {" "}
                {i + 1}{" "}
              </Text>
              <Text style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>{x}</Text>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
