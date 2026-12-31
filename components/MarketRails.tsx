import { useState, useCallback } from "react";
import { View, Text, Image, ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { read } from "../data/device";
import { useWatches, WatchButton } from "./Watching";
import { Pressable } from "./TouchFeedback";
import { Art } from "./ServiceArt";
export function MarketRails() {
  const [recent, set] = useState<any[]>(()=>read<any[]>("recentListings")||[]);
  const { items } = useWatches();
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      set(read<any[]>("recentListings") || []);
    }, []),
  );
  return (
    <>
      {[recent, items.map((x: any) => x.p || x.o).filter(Boolean)].map(
        (rows, i) =>
          rows.length ? (
            <View key={i} style={{ marginTop: 18 }}>
              <Pressable
                onPress={() => router.push(i ? "/watched" : "/recent-products")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 10,
                }}
              >
                <Text style={{ fontFamily: "JakartaBold", fontSize: 19 }}>
                  {i ? "Your watched items" : "Your recently viewed items"}
                </Text>
                <Text
                  style={{
                    fontFamily: "JakartaSemi",
                    textDecorationLine: "underline",
                  }}
                >
                  See all
                </Text>
              </Pressable>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={153}
                decelerationRate="fast"
                contentContainerStyle={{ gap: 11 }}
              >
                {rows.slice(0, 10).map((x: any) => (
                  <Pressable
                    key={x.id}
                    style={{ width: 142, gap: 5 }}
                    onPress={() =>
                      router.push(
                        ((x.title ? "/services-manage?id=" : "/product/") +
                          x.id) as never,
                      )
                    }
                  >
                    <View
                      style={{
                        borderRadius: 16,
                        overflow: "hidden",
                        backgroundColor: "#f2f4f7",
                        height: 142,
                        justifyContent: "center",
                      }}
                    >
                      {x.title ? (
                        <Art title={x.title} image={x.image} cover />
                      ) : (
                        <Image
                          style={{ width: 142, height: 142 }}
                          resizeMode="contain"
                          source={{ uri: x.image_urls?.[0] }}
                        />
                      )}
                      <View style={{ position: "absolute", top: 4, right: 4 }}>
                        <WatchButton
                          mode="heart"
                          product={x.title ? undefined : x.id}
                          service={x.title ? x.id : undefined}
                        />
                      </View>
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{ fontFamily: "JakartaSemi", fontSize: 15 }}
                    >
                      {x.name || x.title}
                    </Text>
                    <Text style={{ fontFamily: "JakartaBold", fontSize: 16 }}>
                      {x.price || x.low
                        ? "GH₵" + (x.price || x.low)
                        : "Request quote"}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null,
      )}
    </>
  );
}
