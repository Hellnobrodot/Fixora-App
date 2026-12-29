import { useLocalSearchParams } from "expo-router";
import { Studio } from "../components/Studio";
export default function StudioDetail() {
  const { page, days } = useLocalSearchParams<{ page: string; days: string }>();
  return <Studio page={page} initialDays={Number(days) || 7} />;
}
