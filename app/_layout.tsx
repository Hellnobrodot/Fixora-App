import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "../constants/theme";

import { AuthProvider } from "../data/AuthContext";

export default function Layout() {
  // Native ON_LOAD downloads on launch. Never reload a form mid-session.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.card },
                animation: "slide_from_right",
              }}
            />
          </>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
