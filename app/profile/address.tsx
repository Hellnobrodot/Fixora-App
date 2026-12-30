import { useState, useEffect } from "react";
import { TextInput, Text, Alert } from "react-native";
import { useRouter } from "expo-router";
import { Page, Btn, ui } from "../../components/OrderKit";
import { usePreference } from "../../data/paymentPreference";
import { saveAddress, useAddress } from "../../data/buyerInfo";
import { Places } from "../../components/Places";
export default function Address() {
  const { value, ready } = usePreference(),
    saved = useAddress(!!value, ready),
    [input, type] = useState<string>(),
    [busy, wait] = useState(false),
    router = useRouter();
  const address = input ?? saved ?? "";
  return (
    <Page title="Delivery address">
      <Text style={ui.meta}>
        Include your building, street, area and town. We’ll use this address for
        purchases and accepted offers.
      </Text>
      <TextInput
        style={ui.field}
        value={address}
        multiline
        maxLength={220}
        placeholder="Your delivery address"
        onChangeText={type}
      />
      <Btn
        label="Save address"
        disabled={busy || address.trim().length < 5}
        onPress={async () => {
          wait(true);
          try {
            await saveAddress(address, ready ? !!value : undefined);
            router.back();
          } catch (e: any) {
            Alert.alert("Could not save address", e.message);
          } finally {
            wait(false);
          }
        }}
      />
      <Places title="Find your area" select={type} />
    </Page>
  );
}
