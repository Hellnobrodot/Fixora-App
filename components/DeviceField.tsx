import { useState } from "react";
import { Pressable, Text, View, Image, StyleSheet } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { BlurView } from "expo-blur";
import Svg, { Path } from "react-native-svg";
import {
  Smartphone,
  Laptop,
  Tablet,
  ChevronDown,
  Check,
  Layers,
  ToolCase,
} from "lucide-react-native";
import { Composer } from "./Composer";
import { colors } from "../constants/theme";
const marks: Record<string, string[]> = require("../assets/brands/marks.json");
const png: Record<string, number> = {
  Tecno: require("../assets/brands/Tecno.png"),
  Infinix: require("../assets/brands/Infinix.png"),
  itel: require("../assets/brands/itel.png"),
  Microsoft: require("../assets/brands/Microsoft.png"),
};
function Logo({ label, image }: { label: string; image?: string }) {
  const [failed, set] = useState(false);
  const mark = marks[label.toLowerCase()];
  const Icon =
    label === "Phone"
      ? Smartphone
      : label === "Tablet"
        ? Tablet
        : ["Laptop", "MacBook"].includes(label)
          ? Laptop
          : label === "Issue"
            ? ToolCase
            : Layers;
  if ((image && !failed) || png[label])
    return (
      <Image
        fadeDuration={0}
        resizeMode="contain"
        style={{ width: 36, height: 36 }}
        onError={() => set(true)}
        source={image && !failed ? { uri: image } : png[label]}
      />
    );
  return mark ? (
    <Svg viewBox="0 0 24 24" width={35} height={35}>
      <Path d={mark[0]} fill={"#" + mark[1]} />
    </Svg>
  ) : (
    <Icon size={23} />
  );
}
export function DeviceField({
  title,
  value,
  items,
  select,
  brand,
  images = {},
  custom = false,
}: {
  title: string;
  value: string;
  items: string[];
  select: (v: string) => void;
  brand?: string;
  images?: Record<string, string | undefined>;
  custom?: boolean;
}) {
  const [open, show] = useState(false),
    [term, type] = useState("");
  const rows = Array.from(new Set(items)).filter((x) =>
    x.toLowerCase().includes(term.trim().toLowerCase()),
  );
  function choose(v: string) {
    show(false);
    select(v);
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          type("");
          show(true);
        }}
        style={s.trigger}
      >
        <Logo label={brand || value || title} image={images[value]} />
        <Text style={s.label}>{value || "Choose " + title.toLowerCase()}</Text>
        <ChevronDown size={19} />
      </Pressable>
      {open && (
        <Composer
          close={() => show(false)}
          compact={items.length < 5 && !custom}
        >
          <BlurView intensity={48} tint="light" style={{ paddingVertical: 12 }}>
            <Text style={{ fontSize: 22, fontWeight: "800" }}>
              {brand ? brand + " · " : ""}
              {title}
            </Text>
          </BlurView>
          {(items.length >= 5 || custom) && (
            <BottomSheetTextInput
              value={term}
              onChangeText={type}
              autoCorrect={false}
              maxLength={80}
              style={s.search}
              placeholder={
                custom
                  ? "Search or enter exact model"
                  : "Search " + title.toLowerCase()
              }
              placeholderTextColor="#60636a"
            />
          )}
          {custom && !!term.trim() && !rows.includes(term.trim()) && (
            <Pressable onPress={() => choose(term.trim())} style={s.row}>
              <Text style={[s.label, { color: colors.blue }]}>
                Use “{term.trim()}”
              </Text>
            </Pressable>
          )}
          {!rows.length && !custom && (
            <Text style={{ paddingVertical: 20 }}>
              No matches. Try another name.
            </Text>
          )}
          {rows.map((v) => (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ checked: v === value }}
              style={s.row}
              onPress={() => choose(v)}
            >
              <View style={{ width: 46, alignItems: "center" }}>
                <Logo label={brand || v} image={images[v]} />
              </View>
              <Text style={s.label}>{v}</Text>
              {v === value && <Check color={colors.blue} />}
            </Pressable>
          ))}
        </Composer>
      )}
    </>
  );
}
const s = StyleSheet.create({
  trigger: {
    padding: 16,
    backgroundColor: "#f5f6f8",
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 60,
  },
  row: {
    paddingVertical: 13,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#dadde3",
  },
  label: { fontSize: 16, fontWeight: "600", flex: 1 },
  search: {
    fontSize: 16,
    height: 50,
    borderRadius: 16,
    paddingHorizontal: 16,
    backgroundColor: "#f2f4f6",
    marginVertical: 8,
  },
});
