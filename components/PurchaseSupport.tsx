import {Dialog as Alert} from "./Dialogs"
import { Pressable } from "./TouchFeedback";
import {  View, Text } from "react-native";
import { useState } from "react";
import { Scene } from "./Scene";
import { Composer } from "./Composer";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";
export function Safety() {
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 20,
        backgroundColor: "#eff5ff",
        gap: 8,
        marginVertical: 12,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Scene name="orders" width={84} />
        <Text style={{ fontSize: 18, fontWeight: "700", flex: 1 }}>
          Keep payments on Brelap
        </Text>
      </View>
      <Text style={{ lineHeight: 21 }}>
        Never transfer money directly to a seller or repairer. Hold a suspicious
        message to report it. Placing an order does not charge you. Review the amount in order details before paying through Paystack.
      </Text>
      <Text style={{ fontWeight: "700" }}>After delivery</Text>
      <Text style={{ lineHeight: 21 }}>
        Report a problem within 24 hours for a refund review. Request a return
        within 3 days in Accra, 7 days elsewhere in Ghana or 30 days
        internationally. Approval depends on review.
      </Text>
    </View>
  );
}
async function submit(kind: string, id: string, reason: string) {
  const { error, data } = await supabase.rpc("report_purchase", {
    kind_in: kind,
    target_in: id,
    reason_in: reason,
  });
  Alert.alert(
    error ? "Couldn’t submit" : "Request received",
    error
      ? "Please check your connection and try again."
      : "Reference " +
          data +
          "\nKeep this for your records. No payment or refund has been processed.",
  );
}
export function reportMessage(id: string) {
  Alert.alert(
    "Report message",
    "Choose a reason.",
    [
      ...["Direct payment request", "Suspected scam", "Abuse"].map((text) => ({
        text,
        onPress: () => void submit("message", id, text),
      })),
    ],
    { cancelable: true },
  );
}
export function OrderHelp({ id }: { id: string }) {
  const [open, set] = useState(false);
  return (
    <>
      <Pressable onPress={() => set(true)} style={{ paddingVertical: 12 }}>
        <Text style={{ color: colors.blue, fontWeight: "700" }}>
          Report a problem or request a return
        </Text>
      </Pressable>
      {open && (
        <Composer close={() => set(false)}>
          <Safety />
          {["Delivery issue", "Return request", "Refund request"].map(
            (reason) => (
              <Pressable
                key={reason}
                style={{ paddingVertical: 18 }}
                onPress={() =>
                  Alert.alert(reason, "Submit this request for review?", [
                    { text: "Cancel" },
                    {
                      text: "Submit",
                      onPress: () => {
                        set(false);
                        void submit("order", id, reason);
                      },
                    },
                  ])
                }
              >
                <Text style={{ fontSize: 17, fontWeight: "600" }}>
                  {reason}
                </Text>
              </Pressable>
            ),
          )}
        </Composer>
      )}
    </>
  );
}
export function AcceptBid({
  listing,
  amount,
  label,
  done,
}: {
  listing: string;
  amount: number;
  label: string;
  done: () => void;
}) {
  const [busy, set] = useState(false);
  async function accept() {
    set(true);
    const { error } = await supabase.rpc("accept_fixora_bid", {
      listing,
      expected: amount,
    });
    set(false);
    if (error) return Alert.alert("Cannot accept bid", error.message);
    Alert.alert(
      "Bid accepted",
      "The buyer has been notified. Payment is pending. Wait for confirmed payment before shipping.",
    );
    done();
  }
  return (
    <Pressable
      disabled={busy}
      style={{ paddingVertical: 16 }}
      onPress={() =>
        Alert.alert(
          "Accept " + label + "?",
          "This closes the listing and creates an unpaid order. Online payments are unavailable.",
          [
            { text: "Cancel" },
            { text: "Accept bid", onPress: () => void accept() },
          ],
        )
      }
    >
      <Text style={{ color: colors.blue, fontSize: 16, fontWeight: "700" }}>
        {busy ? "Accepting…" : "Accept highest bid · " + label}
      </Text>
    </Pressable>
  );
}
