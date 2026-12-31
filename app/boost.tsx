import { useLocalSearchParams, useRouter } from "expo-router";
import { Promotion } from "../components/Promotion";
export default function Boost() {
  const { id } = useLocalSearchParams<{ id?: string }>(),
    router = useRouter();
  return <Promotion initial={id} close={() => router.back()} />;
}
