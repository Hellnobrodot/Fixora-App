import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Page } from "../components/OrderKit";
import { Image } from "../components/DeviceImage";
import { Pressable } from "../components/TouchFeedback";
import { WatchButton } from "../components/Watching";
import { read, save } from "../data/device";
import { productCache } from "../data/fixoraRepository";
export default function Recent() {
  const router = useRouter();
  const [items, set] = useState(() => read<any[]>("recentListings") || []);
  return (
    <Page title="Recently viewed">
      {items.length ? (
        <Pressable
          onPress={() => {
            set([]);
            save("recentListings", []);
          }}
          style={{ padding: 12, alignSelf: "flex-end" }}
        >
          <Text>Clear history</Text>
        </Pressable>
      ) : (
        <Text>Items you open will appear here.</Text>
      )}
      {items.map((row) => {
        const p = productCache.find((x) => x.id === row.id) || row;
        return (
          <Pressable
            key={p.id}
            onPress={() => router.push(("/product/" + p.id) as never)}
            style={{
              flexDirection: "row",
              gap: 14,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderColor: "#eee",
            }}
          >
            <Image
              source={{ uri: p.image_urls?.[0] }}
              resizeMode="contain"
              style={{
                width: 98,
                height: 114,
                borderRadius: 14,
                backgroundColor: "#f6f6f7",
              }}
            />
            <View style={{ flex: 1, gap: 5 }}>
              <Text numberOfLines={2}>{p.name}</Text>
              <Text style={{ fontFamily: "JakartaBold" }}>
                {p.currency} {p.current_bid || p.price}
              </Text>
              <WatchButton product={p.id} owner={p.seller_id} />
            </View>
          </Pressable>
        );
      })}
    </Page>
  );
}
