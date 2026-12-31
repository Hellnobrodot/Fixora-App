import {OrderArrow} from "./OrderArrow"
import { useState } from "react";
import { View, Text } from "react-native";
import { MediaPreview } from "./MediaPreview";
import { Pressable, ScrollView } from "./TouchFeedback";
import { Creative } from "../data/promotion";
import { useAuth } from "../data/AuthContext";
const layouts = ["Feed", "Stories", "Products", "Services", "Reels"];
export function PlacementPreview({
  items,
  goal,
}: {
  items: Creative[];
  goal: string;
}) {
  const [layout, choose] = useState("Feed"),
    [id, pick] = useState(""),
    user = useAuth().session?.user;
  const item = items.find((x) => x.id === id) || items[0];
  if (!item) return null;
  const vertical = layout === "Stories" || layout === "Reels",
    market = layout === "Products" || layout === "Services",
    title = item.title || "",
    ai = /^AI generated\s/i.test(title);
  const name =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.username ||
    "Your profile";
  const cta =
    goal === "Chat"
      ? "Send message"
      : goal === "Profile"
        ? "View profile"
        : item.kind === "Live"
          ? "Join Live"
          : item.kind==="Product"?"Order now":"View details";
  const color = vertical ? "white" : "#14161a";
  return (
    <View style={{ gap: 12, paddingVertical: 14 }}>
      <Text style={{ fontWeight: "700", fontSize: 16 }}>Placement preview</Text>
      {items.length > 1 && (
        <ScrollView horizontal>
          {items.map((x, i) => (
            <Pressable
              key={x.id}
              onPress={() => pick(x.id)}
              style={{ padding: 10 }}
            >
              <Text style={{ fontWeight: x.id === item.id ? "800" : "400" }}>
                Creative {i + 1}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {layouts.map((l) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: l === layout }}
            key={l}
            onPress={() => choose(l)}
            style={{
              backgroundColor: l === layout ? "#dfecff" : "#f4f5f7",
              padding: 11,
              borderRadius: 24,
              marginRight: 6,
            }}
          >
            <Text style={{ fontWeight: "600" }}>{l}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View
        style={{
          backgroundColor: vertical ? "#192945" : "white",
          alignSelf: "center",
          width: vertical ? 198 : market ? "84%" : "100%",
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "#ddd",
          overflow: "hidden",
        }}
      >
        {vertical && item.cover && (
          <View style={{ position: "absolute", inset: 0, opacity: 0.68 }}>
            <MediaPreview
              key={item.id}
              uri={item.cover}
              muted
              playing={false}
              paused
              style={{ width: "100%", height: "100%" }}
            />
          </View>
        )}
        <View
          style={{ padding: 12, gap: 5, height: vertical ? 330 : undefined }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                backgroundColor: "#e2edff",
                borderRadius: 22,
                width: 33,
                height: 33,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text>{name[0]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color, fontWeight: "700" }} numberOfLines={1}>
                {name}
              </Text>
              <Text style={{ color, fontSize: 11 }}>
                Sponsored{ai ? " · AI content" : ""}
              </Text>
            </View>
            <Text style={{ color }}>•••</Text>
          </View>
          {vertical && <View style={{ flex: 1 }} />}
          {market && item.cover && (
            <MediaPreview
              uri={item.cover}
              muted
              playing={false}
              paused
              style={{ width: "100%", height: 155, borderRadius: 12 }}
            />
          )}
          <Text
            style={{
              color,
              fontSize: market ? 17 : 15,
              fontWeight: market ? "700" : "400",
              marginVertical: 7,
            }}
            numberOfLines={4}
          >
            {title.replace(/^AI generated\s+/i, "")}
          </Text>
          {!market && !vertical && item.cover && (
            <MediaPreview
              uri={item.cover}
              muted
              paused
              playing={false}
              style={{ width: "100%", height: 165 }}
            />
          )}
          {(vertical || cta==="Order now") && <OrderArrow color={vertical?"white":"#1564ed"}/>}
          <View
            style={{
              alignSelf: vertical ? "center" : market ? "stretch" : "flex-end",
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: vertical ? 22 : 9,
              backgroundColor: vertical ? "white" : "#1564ed",
            }}
          >
            <Text
              style={{
                textAlign: "center",
                fontWeight: "600",
                color: vertical ? "black" : "white",
              }}
            >
              {cta}
            </Text>
          </View>
        </View>
      </View>
      <Text style={{ color: "#657082", fontSize: 12 }}>
        Preview only. Actual placement depends on eligibility and review.
      </Text>
    </View>
  );
}
