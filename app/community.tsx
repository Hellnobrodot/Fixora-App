import { useLocalSearchParams } from "expo-router";
import { MainPager } from "../components/MainPager";
import RouteErrorFallback from "../components/RouteErrorFallback";
export default function Community() {
  const params = useLocalSearchParams<{ messageTo?: string | string[]; storyId?: string | string[] }>();
  const messageTo = Array.isArray(params.messageTo) ? params.messageTo[0] : params.messageTo;
  const storyId = Array.isArray(params.storyId) ? params.storyId[0] : params.storyId;
  return <MainPager initial="community" messageTo={messageTo} storyId={storyId} />;
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error("[Brelap] Community route failed:", error);
  return <RouteErrorFallback title="Community" retry={retry} />;
}
