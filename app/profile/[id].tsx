import { useLocalSearchParams } from "expo-router";
import ProfileScreen from "../../components/ProfileScreen";
import RouteErrorFallback from "../../components/RouteErrorFallback";
export default function PublicProfileRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id || "";
  return <ProfileScreen profileId={id} />;
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error("[Fixora] Public profile route failed:", error);
  return <RouteErrorFallback title="Profile" retry={retry} />;
}
