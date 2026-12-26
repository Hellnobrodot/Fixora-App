import { SafeAreaView } from "react-native-safe-area-context";
import { ProfileMenuPage } from "../components/MainPager";
import { colors } from "../constants/theme";
import RouteErrorFallback from "../components/RouteErrorFallback";

export default function Profile() {
  return <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.card }}><ProfileMenuPage /></SafeAreaView>;
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error("[Fixora] Profile menu route failed:", error);
  return <RouteErrorFallback title="Profile" retry={retry} />;
}
