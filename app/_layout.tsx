import {monitorRoot} from "../data/monitoring";
import "../data/pushGuard";
import {DeviceCheck} from "../components/Verification"
import {MenuProvider} from "react-native-popup-menu"
import {DialogHost} from "../components/Dialogs"
import {Calls} from "../components/Calls";
import {Heartbeat} from "../components/Activity"
import {Offline} from "../components/Offline"
import {UpdateReader} from "../components/UpdateReader"
import {Alerts} from "../components/Alerts"
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "../constants/theme";

import { AuthProvider } from "../data/AuthContext";

function Layout() {
  const [loaded, failed] = useFonts({
    Jakarta: require("@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf"),
    JakartaSemi: require("@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"),
    JakartaBold: require("@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"),
  });
  if (!loaded && !failed) return null;
  // Native ON_LOAD downloads on launch. Never reload a form mid-session.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <MenuProvider backHandler><AuthProvider><Calls><UpdateReader>
          <>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.card },
                animation: "slide_from_right",
              }}
            />
          <DeviceCheck/><Heartbeat/><Alerts/><Offline/>
          </>
        </UpdateReader></Calls></AuthProvider><DialogHost/></MenuProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
export default monitorRoot(Layout);
