import { FilledIcon as Ionicons } from "./FilledIcon";
import { useState } from "react";
import { Pressable } from "./TouchFeedback";
import { StyleSheet, TextInput, type StyleProp, type TextInputProps, type TextStyle, View, type ViewStyle } from "react-native";
import { colors, radius } from "../constants/theme";

type PasswordFieldProps = Omit<TextInputProps, "secureTextEntry"> & {
  ref?: import("react").Ref<TextInput>;
  inputStyle?: StyleProp<TextStyle>;
  wrapperStyle?: StyleProp<ViewStyle>;
};

export function PasswordField({ ref, inputStyle, wrapperStyle, ...inputProps }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={[styles.wrapper, wrapperStyle]}>
      <TextInput ref={ref} autoCapitalize="none" autoCorrect={false} {...inputProps} secureTextEntry={!visible} style={[styles.input, inputStyle]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        accessibilityState={{ selected: visible }}
        hitSlop={8}
        onPress={() => setVisible(value => !value)}
        style={styles.toggle}
      >
        <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    minHeight: 50,
    color: colors.ink,
    paddingVertical: 8,
  },
  toggle: {
    width: 36,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
});
