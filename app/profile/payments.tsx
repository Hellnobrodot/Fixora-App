import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Image, Alert, Pressable, Text, View, StyleSheet } from "react-native";
import { colors } from "../../constants/theme";
import { ProfileDetailShell } from "../../components/ProfileDetailShell";
import { methods, usePreference } from "../../data/paymentPreference";
import A, { FadeInDown } from "react-native-reanimated";
export default function Payments() {
  const { value, save } = usePreference();
  const select = (v: string) =>
    save(v).catch(() => Alert.alert("Unable to save preference"));
  return (
    <ProfileDetailShell
      title="Payment methods"
      eyebrow="Checkout"
      subtitle="This saves a preference only. Online payments are unavailable. Never share your PIN, card number or verification code in chat."
    >
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: value === "Card" }}
        onPress={() => select("Card")}
        style={{
          backgroundColor: colors.ink,
          borderRadius: 24,
          padding: 22,
          marginTop: 18,
          gap: 20,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text
            style={{ fontFamily: "JakartaBold", fontSize: 18, color: "white" }}
          >
            Debit or credit card
          </Text>
          <Ionicons
            name={value === "Card" ? "checkmark-circle" : "card"}
            color="white"
            size={25}
          />
        </View>
        <View
          style={{
            width: 42,
            height: 31,
            backgroundColor: "#e5bf76",
            borderRadius: 8,
            justifyContent: "center",
          }}
        >
          <View style={{ height: 1, backgroundColor: "#a87936" }} />
        </View>
        <Text
          style={{ fontFamily: "JakartaSemi", color: "white", fontSize: 16 }}
        >
          Visa / Mastercard
        </Text>
      </Pressable>
      <Text style={[s.name, { marginTop: 24 }]}>Mobile money</Text>
      <View style={s.panel}>
        {methods.slice(0, 3).map((name, i) => (
          <A.View entering={FadeInDown.duration(200).delay(i * 45)} key={name}>
            <Pressable
              onPress={() => select(name)}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === name }}
              style={[s.row, value === name && s.active]}
            >
              <View style={s.icon}>
                <Image
                  resizeMode="contain"
                  style={{ width: 58, height: 46, borderRadius: 8 }}
                  source={
                    [
                      require("../../assets/payments/momo.png"),
                      require("../../assets/payments/telecel.png"),
                      require("../../assets/payments/at.png"),
                    ][i]
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.sub}>
                  {i === 2 ? "AirtelTigo" : "Mobile money"}
                </Text>
              </View>
              <Ionicons
                name={value === name ? "checkmark-circle" : "ellipse-outline"}
                size={24}
                color={value === name ? colors.blue : colors.line}
              />
            </Pressable>
          </A.View>
        ))}
      </View>
      {!!value && (
        <Pressable onPress={() => select("")} style={{ paddingVertical: 18 }}>
          <Text style={[s.name, { color: colors.blue }]}>Clear preference</Text>
        </Pressable>
      )}
      <Text style={s.sub}>
        Payments are disabled during testing. No card details, PINs or mobile
        money numbers are stored.
      </Text>
    </ProfileDetailShell>
  );
}
const s = StyleSheet.create({
  panel: { gap: 10, marginVertical: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    gap: 14,
    borderRadius: 18,
    borderColor: colors.line,
    borderWidth: 1,
  },
  active: { borderColor: colors.blue, backgroundColor: colors.soft },
  icon: {
    height: 44,
    width: 64,
    borderRadius: 15,
    backgroundColor: "white",
    justifyContent: "center",
    alignItems: "center",
  },
  name: { fontSize: 16, fontFamily: "JakartaBold", color: colors.ink },
  sub: {
    fontSize: 13,
    lineHeight: 21,
    fontFamily: "Jakarta",
    color: "#586576",
  },
});
