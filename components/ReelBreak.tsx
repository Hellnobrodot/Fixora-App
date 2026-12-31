import { useEffect, useState } from "react";
import { View, Text, Image } from "react-native";
import { useRouter } from "expo-router";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { productCache } from "../data/fixoraRepository";
import { Sponsored } from "./Sponsored";
import { Pressable } from "./TouchFeedback";
export function ReelBreak({
  height,
  active,
  close,
  ordinal,
  post,
}: {
  height: number;
  active: boolean;
  close: () => void;
  ordinal: number;
  post: { id: string; text: string; name: string; image: string };
}) {
  const [live, set] = useState<any>(),
    router = useRouter(),
    uid = useAuth().session?.user.id;
  useEffect(() => {
    let ok = true;
    if (active)
      void supabase.rpc("live_list").then(({ data }) => {
        if (ok) set(data?.find((r: any) => r.live && r.host !== uid));
      });
    return () => {
      ok = false;
    };
  }, [active, uid]);
  const product = productCache.filter(
    (x) => x.seller_id !== uid && x.is_active && x.stock_quantity > 0,
  )[ordinal % Math.max(1, productCache.length)];
  function open(path: string) {
    close();
    router.push(path as never);
  }
  return (
    <View style={{ height, justifyContent: "center", padding: 24, gap: 20 }}>
      <Text style={{ fontFamily: "JakartaBold", color: "white", fontSize: 22 }}>
        Discover on Brelap
      </Text>
      {active && <Sponsored dismiss={close} />}
      {live && (
        <Pressable
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#282838",
            borderRadius: 22,
            padding: 14,
            gap: 12,
          }}
          onPress={() => open("/community?live=" + live.id)}
        >
          {live.flyer && (
            <Image
              source={{ uri: live.flyer }}
              style={{ width: 54, height: 54, borderRadius: 27 }}
            />
          )}
          <Text style={{ color: "white", flex: 1 }} numberOfLines={3}>
            {live.following ? "Following" : "Suggested"} · {live.display_name}
            {"\n"}
            {live.title}
          </Text>
          <Text style={{ color: "#ff879c" }}>Join Live</Text>
        </Pressable>
      )}
      <Pressable
        style={{
          padding: 18,
          backgroundColor: "white",
          borderRadius: 24,
          gap: 12,
        }}
        onPress={() =>
          open(
            product ? "/product/" + product.id : "/community?post=" + post.id,
          )
        }
      >
        <Text style={{ color: "#2363cb", fontFamily: "JakartaBold" }}>
          {product ? "Suggested product" : "Suggested post · " + post.name}
        </Text>
        {product?.image_urls?.[0] && (
          <Image
            source={{ uri: product.image_urls[0] }}
            style={{ height: Math.min(170, height * 0.18), borderRadius: 16 }}
          />
        )}
        <Text
          numberOfLines={3}
          style={{ fontFamily: "JakartaSemi", fontSize: 16 }}
        >
          {product
            ? product.name +
              " · " +
              (product.currency || "GHS") +
              " " +
              product.price
            : post.text || "View post"}
        </Text>
      </Pressable>
      <Text
        onPress={close}
        style={{ color: "white", padding: 12, textAlign: "center" }}
      >
        Swipe up to continue · Close
      </Text>
    </View>
  );
}
