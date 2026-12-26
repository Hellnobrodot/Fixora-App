import ProfileScreen from "../../components/ProfileScreen";
import RouteErrorFallback from "../../components/RouteErrorFallback";
export default function ProfileMeRoute() { return <ProfileScreen />; }

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error("[Fixora] My profile route failed:", error);
  return <RouteErrorFallback title="Your profile" retry={retry} />;
}
