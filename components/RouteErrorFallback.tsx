import { Pressable } from "./TouchFeedback";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../constants/theme";

export default function RouteErrorFallback({ title, retry }: { title: string; retry: () => void }) {
  return <SafeAreaView edges={["top"]} style={styles.safe}>
    <View style={styles.content}>
      <Text style={styles.title}>{title} couldn't be opened</Text>
      <Text style={styles.copy}>The screen hit an unexpected error. Try opening it again.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800", textAlign: "center" },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8, maxWidth: 270 },
  button: { minHeight: 44, marginTop: 18, paddingHorizontal: 22, borderRadius: 13, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#fff", fontSize: 13, fontWeight: "700" },
});
