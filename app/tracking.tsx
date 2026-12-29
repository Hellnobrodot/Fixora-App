import { Redirect, useLocalSearchParams } from "expo-router";
export default function Tracking() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  return (
    <Redirect
      href={
        (requestId ? "/repair-orders?id=" + requestId : "/delivery") as never
      }
    />
  );
}
