import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BusinessCards } from "../components/BusinessCards";
import { IconButton } from "../components/IconButton";
import { ScrollView } from "../components/TouchFeedback";
import { useAuth } from "../data/AuthContext";
export default function Dashboard() {
  const router = useRouter(),
    { vendor } = useLocalSearchParams(),
    uid = useAuth().session?.user.id;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f5f6f9" }}>
      <View
        style={{
          flexDirection: "row",
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 8,
          alignItems: "center",
        }}
      >
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={{ fontFamily: "JakartaBold", fontSize: 17 }}>
          Dashboard
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 4 }}>
        {uid && <BusinessCards key={uid} uid={uid} vendor={vendor === "1"} />}
      </ScrollView>
    </SafeAreaView>
  );
}
