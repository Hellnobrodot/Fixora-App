import { CardBackdrop } from "./CardBackdrop";
import { useState, useCallback, useRef, useEffect } from "react";
import { View, Text, Dimensions, AppState } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { MediaPreview } from "./MediaPreview";
import { ui } from "./OrderKit";
export function Sponsored() {
  const [ad, set] = useState<any>(),
    router = useRouter(),
    uid = useAuth().session?.user.id;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      set(null);
      if (uid)
        supabase.rpc("campaign", { op: "discover" }).then(({ data }) => {
          if (active) set(data);
        });
      return () => {
        active = false;
      };
    }, [uid]),
  );
  const ref = useRef<View>(null);
  useFocusEffect(
    useCallback(() => {
      if (!ad) return;
      let active = true;
      const timer = setInterval(() => {
        if (AppState.currentState === "active")
          ref.current?.measureInWindow((x, y, w, h) => {
            const screen = Dimensions.get("window");
            if (
              active &&
              w > 0 &&
              h > 0 &&
              x + w / 2 > 0 &&
              x + w / 2 < screen.width &&
              y + h / 2 > 0 &&
              y + h / 2 < screen.height - 62
            ) {
              clearInterval(timer);
              void supabase
                .rpc("campaign", { op: "impression", item: ad.boost })
                .then(() => {});
            }
          });
      }, 800);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [ad]),
  );
  if (!ad) return null;
  return (
    <View ref={ref} collapsable={false}>
      <Pressable
        style={[ui.card, ui.row]}
        onPress={() => {
          void supabase
            .rpc("campaign", { op: "click", item: ad.boost })
            .then(() => {});
          router.push(
            ((ad.kind === "Product"
              ? "/product/"
              : ad.kind === "Post"
                ? "/community?post="
                : "/lesson?id=") + ad.id) as never,
          );
        }}
      ><CardBackdrop radius={20} pattern="glass" strength={0.29} />
        {!!ad.cover && (
          <MediaPreview
            uri={ad.cover}
            muted
            paused
            style={{ width: 86, height: 86, borderRadius: 14 }}
          />
        )}
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={ui.meta}>Sponsored · {ad.kind}</Text>
          <Text style={ui.title} numberOfLines={2}>
            {ad.title}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}
