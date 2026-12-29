import { useLocalSearchParams, useRouter } from "expo-router";
import { View, Text, Alert } from "react-native";
import { group } from "../components/GroupUI";
import { Pressable } from "../components/TouchFeedback";
import { useState } from "react";
export default function Invite() {
  const { token } = useLocalSearchParams<{ token: string }>(),
    router = useRouter();
  const [busy, wait] = useState(false);
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 20,
        backgroundColor: "white",
      }}
    >
      <Text style={{ fontSize: 23 }}>Group invitation</Text>
      <Pressable
        disabled={busy}
        onPress={async () => {
          wait(true);
          try {
            const result = await group("link_join", undefined, token);
            Alert.alert(result, "Check Groups in Messages.");
            router.replace("/community");
          } catch (e: any) {
            Alert.alert("Unable to join", e.message);
          } finally {
            wait(false);
          }
        }}
        style={{ padding: 18, backgroundColor: "#156046", borderRadius: 26 }}
      >
        <Text style={{ color: "white" }}>Join or request access</Text>
      </Pressable>
      <Pressable onPress={() => router.replace("/community")}>
        <Text>Cancel</Text>
      </Pressable>
    </View>
  );
}
