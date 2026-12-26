import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { useReducedMotion } from "react-native-reanimated";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { Crew } from "../components/AuthScene";
import { colors } from "../constants/theme";

const slides = [
  [
    "Welcome to Fixora",
    "Meet the people who repair, sell and share the tech you use every day.",
  ],
  [
    "Find a repairer",
    "Choose your device, describe the problem and follow your repair.",
  ],
  [
    "Shop for tech",
    "Explore phones, accessories and parts from the Fixora community.",
  ],
];
export default function Welcome() {
  const { session } = useAuth(),
    router = useRouter(),
    focused = useIsFocused(),
    reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const size = Math.max(110, Math.min(width * 0.84, height * 0.41, 390));
  const [page, setPage] = useState(0),
    [drag, setDrag] = useState(false);
  const ref = useRef<ScrollView>(null);
  const x = useRef(new Animated.Value(0)).current;
  function go(i: number) {
    ref.current?.scrollTo({ x: i * width, animated: !reduced });
    setPage(i);
  }
  useEffect(() => {
    if (!focused || drag || reduced) return;
    const id = setTimeout(() => go((page + 1) % 3), 5500);
    return () => clearTimeout(id);
  }, [page, width, focused, drag, reduced]);
  if (focused && session) return <Redirect href="/" />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.card }}>
      <Text style={s.logo}>
        Fixora<Text style={{ color: colors.accent }}>.</Text>
      </Text>
      <Animated.ScrollView
        ref={ref}
        pagingEnabled
        horizontal
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => setDrag(true)}
        onScrollEndDrag={() => setDrag(false)}
        onMomentumScrollEnd={(e) =>
          setPage(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
      >
        {slides.map(([title, copy], i) => {
          const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
          return (
            <ScrollView
              key={title}
              style={{ width }}
              contentContainerStyle={{
                flexGrow: 1,
                alignItems: "center",
                justifyContent: "space-evenly",
                paddingVertical: 12,
              }}
            >
              <Animated.View
                style={
                  reduced
                    ? {}
                    : {
                        transform: [
                          {
                            scale: x.interpolate({
                              inputRange,
                              outputRange: [0.72, 1, 0.72],
                              extrapolate: "clamp",
                            }),
                          },
                          {
                            translateY: x.interpolate({
                              inputRange,
                              outputRange: [55, 0, 55],
                              extrapolate: "clamp",
                            }),
                          },
                        ],
                      }
                }
              >
                <Crew index={i} size={size} />
              </Animated.View>
              <View style={{ paddingHorizontal: 25, maxWidth: 450 }}>
                <Text style={s.title}>{title}</Text>
                <Text style={s.copy}>{copy}</Text>
              </View>
            </ScrollView>
          );
        })}
      </Animated.ScrollView>
      <View style={s.dots}>
        {slides.map(([title], i) => (
          <Pressable
            key={title}
            onPress={() => go(i)}
            accessibilityLabel={title}
            accessibilityRole="button"
            accessibilityState={{ selected: i === page }}
            style={{ paddingHorizontal: 4, paddingVertical: 17 }}
          >
            <View
              style={{
                height: 7,
                width: i === page ? 25 : 7,
                borderRadius: 7,
                backgroundColor: i === page ? colors.accent : colors.line,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={s.actions}>
        {["Sign in", "Sign up"].map((label, i) => (
          <Pressable
            accessibilityRole="button"
            key={label}
            onPress={() => router.push(i ? "/sign-up" : "/sign-in")}
            style={({ pressed }) => [
              s.button,
              {
                backgroundColor: i ? colors.ink : colors.card,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: "700",
                color: i ? colors.card : colors.ink,
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  logo: {
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -1.4,
    textAlign: "center",
    paddingTop: 18,
    color: colors.ink,
  },
  title: {
    fontSize: 35,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: -1.6,
    textAlign: "center",
    color: colors.ink,
  },
  copy: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    marginTop: 12,
    color: colors.muted,
  },
  dots: { flexDirection: "row", justifyContent: "center" },
  actions: {
    flexDirection: "row",
    padding: 22,
    gap: 12,
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
  },
  button: {
    flex: 1,
    minHeight: 55,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: colors.ink,
    justifyContent: "center",
    alignItems: "center",
  },
});
