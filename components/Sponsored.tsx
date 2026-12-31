import {OrderArrow} from "./OrderArrow"
import { ChevronDown } from "lucide-react-native";
import { useState, useCallback, useRef, useEffect } from "react";
import { View, Text, Dimensions, AppState, Alert } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { MediaPreview } from "./MediaPreview";
import { ui } from "./OrderKit";
export function Sponsored({ dismiss }: { dismiss?: () => void } = {}) {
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
          dismiss?.();
          if (ad.objective === "Chat")
            return router.push({
              pathname: "/chat",
              params: { messageTo: ad.owner_id },
            });
          if (ad.objective === "Profile")
            return router.push(("/profile/" + ad.owner_id) as never);
          router.push(
            ((ad.kind === "Service"
              ? "/services-manage?id="
              : ad.kind === "Live"
                ? "/community?live="
                : ad.kind === "Announcement"
                  ? "/profile/" + ad.owner_id + "?event="
                  : ad.kind === "Product"
                    ? "/product/"
                    : ad.kind === "Post"
                      ? "/community?post="
                      : "/lesson?id=") + ad.id) as never,
          );
        }}
      >
        {!!ad.cover && (
          <MediaPreview
            uri={ad.cover}
            muted
            paused
            style={{ width: 86, height: 86, borderRadius: 14 }}
          />
        )}
        <View style={{ flex: 1, gap: 6 }}>
          <Text
            onPress={(e) => {
              e.stopPropagation();
              Alert.alert(
                "Sponsored · " + ad.kind,
                "This advertiser paid for placement. Your ad preferences control area and interest matching.",
                [
                  {
                    text: "Hide ad",
                    onPress: async () => {
                      set(null);
                      await supabase.rpc("campaign", {
                        op: "hide",
                        item: ad.boost,
                      });
                    },
                  },
                  {
                    text: "Ad settings",
                    onPress: () => {
                      dismiss?.();
                      router.push("/boost" as never);
                    },
                  },
                  { text: "Close" },
                ],
              );
            }}
            style={ui.meta}
          >
            Sponsored · {ad.kind} <ChevronDown size={14} color="#475569" />
          </Text>
          {ad.kind==="Product" && !["Chat","Profile"].includes(ad.objective) && <OrderArrow color="#1564ed"/>}
          <Text style={ui.accent}>
            {ad.objective === "Chat"
              ? "Send message"
              : ad.objective === "Profile"
                ? "View profile"
                : ad.kind === "Live"
                  ? "Join Live"
                  : ad.kind==="Product"?"Order now":"View details"}
          </Text>
          <Text style={ui.title} numberOfLines={2}>
            {String(ad.title||"").replace(/^AI generated\s+/i,"AI content · ")}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}
