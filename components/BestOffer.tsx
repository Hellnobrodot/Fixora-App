import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { Composer } from "./Composer";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
export function BestOffer({
  item,
  ready,setup="/profile/payments",
  signed,
}: {
  item: any;
  ready: boolean;setup?:string;
  signed: boolean;
}) {
  const [open, show] = useState(false),
    [input, set] = useState(""),
    [busy, wait] = useState(false);
  const router = useRouter();
  async function submit() {
    const n = Number(input);
    if (!/^\d+(\.\d{1,2})?$/.test(input) || n <= 0 || n >= Number(item.price))
      return Alert.alert("Enter an amount below the asking price");
    wait(true);
    try {
      const { error } = await supabase.rpc("send_best_offer", {
        listing: item.id,
        price_input: n,
      });
      if (error)
        return Alert.alert(
          error.code === "23505"
            ? "You already have an offer pending"
            : "Could not send offer",
          error.code === "23505" ? "Check Bids & offers." : error.message,
        );
      show(false);
      set("");
      router.push("/offers?tab=Sent" as never);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Pressable
        onPress={() =>
          !signed
            ? router.push("/sign-in")
            : !ready
              ? router.push(setup as never)
              : show(true)
        }
        style={{
          borderRadius: 24,
          borderWidth: 1,
          padding: 13,
          marginVertical: 14,
        }}
      >
        <Text style={{ textAlign: "center", fontFamily: "JakartaSemi" }}>
          Make an offer
        </Text>
      </Pressable>
      {open && (
        <Composer fit close={() => show(false)}>
          <View style={{ padding: 20, gap: 14 }}>
            <Text style={{ fontFamily: "JakartaSemi", fontSize: 20 }}>
              Make an offer
            </Text>
            <Text>
              {item.name} · {item.currency} {item.price}
            </Text>
            <BottomSheetTextInput
              autoFocus
              keyboardType="decimal-pad"
              placeholder="Your offer"
              value={input}
              onChangeText={set}
              style={{
                padding: 16,
                fontSize: 20,
                backgroundColor: "#f3f4f6",
                borderRadius: 14,
              }}
            />
            <Text>If accepted, your order will be ready for payment.</Text>
            <Pressable
              disabled={busy}
              onPress={submit}
              style={{ padding: 16, backgroundColor: "#111", borderRadius: 24 }}
            >
              <Text
                style={{
                  color: "white",
                  textAlign: "center",
                  fontFamily: "JakartaSemi",
                }}
              >
                {busy ? "Sending…" : "Send offer"}
              </Text>
            </Pressable>
          </View>
        </Composer>
      )}
    </>
  );
}
