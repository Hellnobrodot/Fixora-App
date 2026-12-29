import { Scene } from "./Scene";
import { FilledIcon as Ionicons } from "./FilledIcon";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ReactNode, useEffect, useRef } from "react";
import { Animated, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "../constants/theme";
import { IconButton } from "./IconButton";

export function ProfileDetailShell({
  title,
  eyebrow,
  subtitle,
  children,
}: {
  title: string;
  eyebrow: string;
  subtitle: string;
  children: ReactNode;
}) {
  const compact = eyebrow === "YOUR PREFERENCES" || eyebrow === "FIXORA";
  const router = useRouter();
  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(entrance, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [entrance]);
  return (
    <SafeAreaView
      style={[styles.safe, compact && { backgroundColor: "#f6f6f7" }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.content,
          compact && { padding: 12, paddingTop: 0 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.header,
            compact && {
              marginHorizontal: -12,
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: "white",
            },
          ]}
        >
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.headerTitle,
              compact && {
                flex: 1,
                letterSpacing: -0.35,
                textAlign: "center",
                fontSize: 17,
                color: colors.ink,
              },
            ]}
          >
            {compact ? title : eyebrow}
          </Text>
          <View style={styles.spacer} />
        </View>
        <Animated.View
          style={{
            opacity: entrance,
            transform: [
              {
                translateY: entrance.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0],
                }),
              },
            ],
          }}
        >
          {!compact && <Text style={styles.title}>{title}</Text>}
          {eyebrow !== "YOUR PREFERENCES" && (
            <Text
              style={[
                styles.subtitle,
                compact && { fontFamily: "Jakarta", fontSize: 13, padding: 8 },
              ]}
            >
              {subtitle}
            </Text>
          )}
          {!compact && <View style={styles.rule} />}
          {children}
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function DetailSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action && <Text style={styles.sectionAction}>{action}</Text>}
      </View>
      {children}
    </View>
  );
}

export function DetailEmpty({
  emoji,
  title,
  copy,
}: {
  emoji: string;
  title: string;
  copy: string;
}) {
  return (
    <View style={styles.empty}>
      <Scene name={emoji === "📚" ? "learning" : "saved"} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyCopy}>{copy}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, paddingBottom: 44 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontSize: 14,
    letterSpacing: 1,
    fontFamily: "JakartaBold",
    color: colors.blue,
  },
  spacer: { width: 42 },
  eyebrow: {
    fontSize: 14,
    color: colors.accent,
    fontWeight: "800",
    letterSpacing: 0.9,
    marginTop: 29,
  },
  title: {
    fontSize: 29,
    lineHeight: 38,
    color: colors.ink,
    fontFamily: "JakartaBold",
    letterSpacing: -0.8,
    marginTop: 18,
  },
  subtitle: {
    fontFamily: "JakartaSemi",
    color: "#586576",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 7,
  },
  rule: { height: 1, backgroundColor: colors.line, marginTop: 22 },
  section: { marginTop: 23 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
  },
  sectionTitle: { color: colors.ink, fontSize: 18, fontFamily: "JakartaBold" },
  sectionAction: { color: colors.blue, fontSize: 14, fontWeight: "800" },
  empty: { alignItems: "center", paddingTop: 38, paddingHorizontal: 24 },
  emptyEmoji: { fontSize: 43 },
  emptyTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: "800",
    marginTop: 13,
  },
  emptyCopy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 6,
  },
});

export const detailStyles = styles;
