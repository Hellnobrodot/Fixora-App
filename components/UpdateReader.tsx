import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  ReactNode,
} from "react";
import {
  Image,
  Modal,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import LottieView from "lottie-react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useAuth } from "../data/AuthContext";
import { read, save } from "../data/device";
import { Notice, noticeTitle } from "../data/alerts";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";

const Reader = createContext<(n: Notice) => void>(() => {});
export const useUpdateReader = () => useContext(Reader);
const pages = [
  {
    title: "Welcome to Brelap",
    body: "Meet the people who sell, repair and teach near you. Follow them to see what they share.",
    image: require("../supabase/templates/art/friends.gif"),
  },
  {
    title: "Find your next device",
    body: "Compare prices, check the condition and save favourites to your watchlist.",
    art: require("../design/lottie/shop.json"),
  },
  {
    title: "Get it fixed",
    body: "Find a nearby repairer, compare quotes and follow your repair from drop-off to collection.",
    art: require("../design/lottie/repair.json"),
  },
  {
    title: "Learn from the community",
    body: "Explore courses and classes, practise new skills and share what you make.",
    art: require("../design/lottie/learning.json"),
  },
  {
    title: "Keep track of your money",
    body: "Review your orders and wallet activity in Brelap. Keep your PIN and one-time codes private.",
    image: require("../supabase/templates/art/money.gif"),
  },
];
export function UpdateReader({ children }: { children: ReactNode }) {
  const uid = useAuth().session?.user.id;
  const [notice, show] = useState<Notice>(),
    [index, set] = useState(0);
  const pager = useRef<ScrollView>(null),
    router = useRouter(),
    motionOff = useReducedMotion();
  const { width, height } = useWindowDimensions(),
    w = Math.min(440, width - 32);
  const close = () => show(undefined);
  const open = (n: Notice) => {
    set(0);
    show(n);
  };
  useEffect(() => {
    close();
    if (!uid || read("welcome:" + uid)) return;
    let active = true;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc("claim_brelap_welcome");
      if (!active || error) return;
      save("welcome:" + uid, true, uid);
      if (data)
        show(
          (current) =>
            current ?? {
              id: data,
              recipient_id: uid,
              type: "system",
              entity_type: "welcome",
              is_read: false,
            },
        );
    }, 1200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [uid]);
  const tour = notice?.entity_type === "welcome";
  const last = index === pages.length - 1;
  function go(i: number) {
    set(i);
    pager.current?.scrollTo({ x: w * i, animated: !motionOff });
  }
  const action =
    notice?.entity_type === "growth"
      ? ["Account safety", "/profile/safety"]
      : notice?.entity_type === "promote_service"
        ? ["Review service", "/services-manage?id=" + notice.entity_id]
        : notice?.entity_type?.startsWith("promote_")
          ? ["Explore boosts", "/boost?id=" + notice.entity_id]
          : undefined;
  return (
    <Reader.Provider value={open}>
      {children}
      {notice && notice.recipient_id === uid && (
        <Modal transparent animationType="fade" onRequestClose={close}>
          <View
            style={{
              flex: 1,
              backgroundColor: "#06173380",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <View
              style={{
                width: w,
                backgroundColor: "white",
                borderRadius: 26,
                overflow: "hidden",
                maxHeight: height * 0.86,
              }}
            >
              {tour ? (
                <>
                  <ScrollView
                    key={w}
                    ref={pager}
                    horizontal
                    pagingEnabled
                    contentOffset={{ x: index * w, y: 0 }}
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={(e) =>
                      set(
                        Math.max(
                          0,
                          Math.min(
                            4,
                            Math.round(e.nativeEvent.contentOffset.x / w),
                          ),
                        ),
                      )
                    }
                    style={{ height: Math.min(390, height * 0.6) }}
                  >
                    {pages.map((p, i) => (
                      <ScrollView
                        key={p.title}
                        style={{ width: w }}
                        contentContainerStyle={{ padding: 22 }}
                      >
                        {p.art ? (
                          <LottieView
                            style={{ height: height * 0.23, width: w - 44 }}
                            source={p.art}
                            autoPlay={!motionOff && i === index}
                            loop={!motionOff}
                          />
                        ) : (
                          <Image
                            source={p.image}
                            resizeMode="contain"
                            style={{ height: height * 0.23, width: w - 44 }}
                          />
                        )}
                        <Text style={s.title}>{p.title}</Text>
                        <Text style={s.body}>{p.body}</Text>
                      </ScrollView>
                    ))}
                  </ScrollView>
                  <View style={s.row}>
                    {pages.map((p, i) => (
                      <View
                        key={p.title}
                        style={{
                          backgroundColor: i === index ? "#1267ee" : "#dae3ef",
                          width: i === index ? 20 : 7,
                          height: 7,
                          borderRadius: 5,
                        }}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <ScrollView contentContainerStyle={{ padding: 24 }}>
                  <Text style={s.title}>{noticeTitle(notice)}</Text>
                  <Text selectable style={s.body}>
                    {notice.message?.trim() ||
                      "There are no additional details for this update."}
                  </Text>
                  {action && (
                    <Pressable
                      onPress={() => {
                        close();
                        router.push(action[1] as never);
                      }}
                    >
                      <Text style={s.link}>{action[0]}</Text>
                    </Pressable>
                  )}
                </ScrollView>
              )}
              <View style={[s.row, { padding: 14 }]}>
                {tour && index > 0 && (
                  <Pressable onPress={() => go(index - 1)}>
                    <Text style={s.link}>Go back</Text>
                  </Pressable>
                )}
                {tour && !last && (
                  <Pressable onPress={close}>
                    <Text style={s.link}>Skip</Text>
                  </Pressable>
                )}
                <Pressable
                  style={{
                    flex: 1,
                    backgroundColor: "#1267ee",
                    borderRadius: 26,
                  }}
                  onPress={tour && !last ? () => go(index + 1) : close}
                >
                  <Text style={[s.link, { color: "white" }]}>
                    {tour && !last ? "Next" : "Close"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </Reader.Provider>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  title: {
    fontFamily: "JakartaBold",
    fontSize: 22,
    color: "#102039",
    marginVertical: 12,
  },
  body: {
    fontFamily: "Jakarta",
    fontSize: 16,
    lineHeight: 25,
    color: "#34445a",
  },
  link: {
    fontFamily: "JakartaBold",
    color: "#1267ee",
    padding: 12,
    textAlign: "center",
  },
});
