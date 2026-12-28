import { useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "./DeviceImage";
import { identitySource } from "./identity";
import { Pressable } from "./TouchFeedback";

export function ProfilePhotoPreview({ uri, close }: { uri: string; close: () => void }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.toolbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={close} style={styles.close}>
            <Ionicons name="close" size={26} color="white" />
          </Pressable>
        </View>
        <Pressable quiet accessibilityRole="button" accessibilityLabel="Dismiss photo preview" onPress={close} style={styles.stage}>
          <Image
            source={identitySource(uri)}
            resizeMode="contain"
            style={styles.image}
            onLoad={() => setStatus("ready")}
            onError={() => setStatus("error")}
          />
          {status === "loading" && <ActivityIndicator color="white" />}
          {status === "error" && <Text style={styles.error}>Couldn’t load this photo.</Text>}
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#09090c" },
  toolbar: { alignItems: "flex-end", paddingHorizontal: 8 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
  image: { position: "absolute", width: "100%", height: "100%" },
  error: { color: "white", fontSize: 15 },
});
