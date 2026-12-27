import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Alert, Pressable, Text, View, StyleSheet } from "react-native";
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
      subtitle="Choose a preferred method for checkout on this device."
    >
      <View style={s.panel}>
        {methods.map((name, i) => (
          <A.View entering={FadeInDown.duration(200).delay(i * 45)} key={name}>
            <Pressable
              onPress={() => select(name)}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === name }}
              style={[s.row, value === name && s.active]}
            >
              <View style={s.icon}>
                <Ionicons
                  name={i === 3 ? "card-outline" : "phone-portrait-outline"}
                  size={22}
                  color={colors.blue}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.sub}>
                  {i === 3 ? "Visa or Mastercard" : "Mobile money"}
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
    width: 44,
    borderRadius: 15,
    backgroundColor: colors.soft,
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
