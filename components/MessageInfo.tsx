import { useEffect, useState } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../supabase";
type Info = {
  sent: string;
  delivered: string | null;
  opened: string | null;
  received: boolean;
  read: boolean;
};
export function MessageInfo({ id, mine }: { id: string; mine: boolean }) {
  const [info, set] = useState<Info>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    async function read() {
      const { data, error } = await supabase.rpc("fixora_message_info", {
        target: id,
      });
      if (live) {
        fail(!!error || !data);
        if (data) set(data);
      }
    }
    void read();
    const timer = setInterval(read, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id]);
  function event(title: string, stamp: string | null, reached: boolean) {
    return (
      <View
        style={{
          flexDirection: "row",
          gap: 12,
          alignItems: "center",
          borderTopWidth: 0.5,
          borderColor: "#ddd",
          paddingVertical: 16,
        }}
      >
        <Ionicons
          name={title === "Sent" ? "checkmark" : "checkmark-done"}
          size={23}
          color={title === "Read" && reached ? "#1576e4" : "#8891a1"}
        />
        <View>
          <Text style={{ fontSize: 16, fontWeight: "600" }}>{title}</Text>
          <Text style={{ marginTop: 5, color: "#626976" }}>
            {stamp
              ? new Date(stamp).toLocaleString()
              : reached
                ? "Time unavailable"
                : title === "Read"
                  ? "Not read yet"
                  : "Not delivered yet"}
          </Text>
        </View>
      </View>
    );
  }
  return (
    <View>
      <Text style={{ fontSize: 19, fontWeight: "700", marginVertical: 14 }}>
        Message info
      </Text>
      {!mine && (
        <Text style={{ marginBottom: 12 }}>
          Delivery and read times for your account
        </Text>
      )}
      {failed ? (
        <Text>Couldn’t refresh message info.</Text>
      ) : !info ? (
        <ActivityIndicator />
      ) : null}
      {info && (
        <>
          {event("Read", info.opened, info.read)}
          {event("Delivered", info.delivered, info.received || info.read)}
          {event("Sent", info.sent, true)}
        </>
      )}
    </View>
  );
}
