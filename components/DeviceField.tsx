import {Image} from "./DeviceImage"
import { modelPictures } from "../data/modelPictures";
import { MaterialCommunityIcons } from "@expo/vector-icons";
const phones: Record<string, number> = {
  "12": require("../assets/devices/12.png"),
  "12mini": require("../assets/devices/12mini.png"),
  "13": require("../assets/devices/13.png"),
  "13mini": require("../assets/devices/13mini.png"),
  "17": require("../assets/devices/17.png"),
  Air: require("../assets/devices/Air.png"),
  "Galaxy S24 Ultra": require("../assets/devices/GalaxyS24Ultra.png"),
  "Pixel 8": require("../assets/devices/Pixel8.png"),
  "Pixel 8 Pro": require("../assets/devices/Pixel8Pro.png"),
  "11": require("../assets/devices/11.png"),
  "14": require("../assets/devices/14.png"),
  "14Plus": require("../assets/devices/14Plus.png"),
  "14Pro": require("../assets/devices/14Pro.png"),
  "14ProMax": require("../assets/devices/14ProMax.png"),
  "15": require("../assets/devices/15.png"),
  "15Plus": require("../assets/devices/15Plus.png"),
  "15Pro": require("../assets/devices/15Pro.png"),
  "15ProMax": require("../assets/devices/15ProMax.png"),
  "16": require("../assets/devices/16.png"),
  "16Plus": require("../assets/devices/16Plus.png"),
  "16Pro": require("../assets/devices/16Pro.png"),
  "16ProMax": require("../assets/devices/16ProMax.png"),
  "16e": require("../assets/devices/16e.png"),
  "17Pro": require("../assets/devices/17Pro.png"),
  "17ProMax": require("../assets/devices/17ProMax.png"),
};
export const issueArt: Record<
  string,
  [keyof typeof MaterialCommunityIcons.glyphMap, string]
> = {
  "Broken screen": ["cellphone-off", "#7652db"],
  Battery: ["battery-charging-80", "#129567"],
  "Charging port": ["usb-port", "#ea841f"],
  Camera: ["camera", "#1564ce"],
  Speaker: ["volume-high", "#ba458b"],
  "Water damage": ["water", "#00a2d0"],
  Software: ["application-cog", "#4655cc"],
  Motherboard: ["chip", "#12786e"],
  "Other issue": ["tools", "#754e3b"],
};
import { useState } from "react";
import { Pressable } from "./TouchFeedback";
import { Text, View,  StyleSheet } from "react-native";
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
const symptomIcon: Record<
  string,
  keyof typeof MaterialCommunityIcons.glyphMap
> = {
  "Cracked glass": "glass-fragile",
  "Shattered display": "cellphone-remove",
  "Black display": "monitor-off",
  "Lines on screen": "format-line-spacing",
  Flickering: "brightness-6",
  "Touch not working": "gesture-tap",
  "Ghost touch": "gesture-double-tap",
  "Dark spots or ink bleed": "water-opacity",
  "Screen lifting": "layers-triple",
  "Dim backlight": "brightness-4",
  Discolouration: "palette",
  "Drains quickly": "battery-arrow-down",
  "Won't charge": "battery-off",
  "Swollen battery": "battery-alert",
  Overheating: "thermometer-high",
  "Random shutdowns": "power",
  "Stuck percentage": "battery-50",
  "Battery not detected": "battery-unknown",
  "Battery replacement": "battery-plus",
  "Loose connection": "connection",
  "Not charging": "power-plug-off",
  "Port damaged": "usb",
  "Slow charging": "flash-outline",
  "Only charges at an angle": "angle-acute",
  "Cable stuck": "cable-data",
  "Moisture warning": "water-alert",
  "USB data not working": "usb-flash-drive-outline",
  "Blurry photos": "image-off",
  "Camera won't open": "camera-off",
  "Flash not working": "flash-off",
  "Cracked lens": "camera-iris",
  "Focus keeps shifting": "focus-field",
  "Front camera failure": "camera-front",
  "Rear camera failure": "camera-rear",
  "Black preview": "camera-outline",
  "No sound": "volume-off",
  "Low volume": "volume-low",
  "Distorted audio": "waveform",
  "Microphone issue": "microphone-off",
  "Earpiece failure": "ear-hearing-off",
  "Sound cuts out": "volume-mute",
  "Headphone mode stuck": "headphones",
  "Phone got wet": "water-outline",
  "Liquid spill": "cup-water",
  "Liquid warning": "water-alert-outline",
  Corrosion: "chemical-weapon",
  "Screen fogging": "weather-fog",
  "No power after spill": "power-off",
  "Audio issues after spill": "speaker-off",
  "Boot loop": "restart-alert",
  "Frozen screen": "snowflake",
  "Forgot passcode": "lock-reset",
  "Apps crashing": "apps",
  "Update failed": "update",
  "Slow performance": "speedometer-slow",
  "Storage issue": "harddisk",
  "Backup or restore": "backup-restore",
  "No power": "power-standby",
  "Short circuit": "flash-alert",
  "Intermittent fault": "pulse",
  "No network": "signal-off",
  "Wi-Fi or Bluetooth failure": "wifi-off",
  "Random restarts": "restart",
  "Damaged connector": "audio-input-rca",
  "Needs diagnosis": "stethoscope",
  "Physical damage": "hammer-wrench",
  "Intermittent issue": "timer-alert",
  "Buttons not working": "gesture-tap-button",
  "Keyboard or trackpad": "keyboard",
  "Back cover damage": "cellphone-cog",
  "Broken hinge": "laptop",
  "Display cable fault": "monitor-shimmer",
  "External display only": "monitor",
  "Webcam not detected": "webcam",
  "Blurry video": "video-off",
  "Not sure": "help-circle",
};
const categories: Record<string, number> = {
  Phones: require("../assets/devices/phone-product.png"),
  Tablets: require("../assets/devices/tablet-product.png"),
  Computers: require("../assets/devices/laptop-product.png"),
  Parts: require("../assets/devices/parts-product.png"),
  Tools: require("../assets/devices/tools-product.png"),
  Accessories: require("../assets/devices/accessories-product.png"),
  "MacBook Air": require("../assets/devices/macbook.jpg"),
};
export function Logo({
  label,
  image,
  model,
}: {
  label: string;
  image?: string;
  model?: string;
}) {
  const [failed, set] = useState<string>();
  const local =
    (model === "iPhone 18" ? modelPictures["iPhone 18 Pro"] : null) ||
    categories[model || ""] ||
    modelPictures[model || ""] ||
    (model?.startsWith("iPhone ")
      ? phones[model.slice(7).replace(/ /g, "")]
      : phones[model || ""]);
  if (local)
    return (
      <Image
        source={local}
        resizeMode="contain"
        style={{ width: 48, height: 54 }}
      />
    );
  if (symptomIcon[label])
    return (
      <MaterialCommunityIcons
        name={symptomIcon[label]}
        size={27}
        color="#2874bc"
      />
    );
  const art = issueArt[label];
  if (art)
    return <MaterialCommunityIcons name={art[0]} color={art[1]} size={30} />;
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
  if ((image && failed !== image) || png[label])
    return (
      <Image
        fadeDuration={0}
        resizeMode="contain"
        style={{ width: 36, height: 36 }}
        onError={() => set(image)}
        source={image && failed !== image ? { uri: image } : png[label]}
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
  icon,
  optionIcons,
  clearable=false,
  custom = false,
}: {
  title: string;
  value: string;
  items: string[];
  select: (v: string) => void;
  brand?: string;
  images?: Record<string, string | undefined>;
  optionIcons?: Record<string,keyof typeof MaterialCommunityIcons.glyphMap>;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  clearable?:boolean;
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
        {icon ? <MaterialCommunityIcons name={optionIcons?.[value]??icon} size={25}/> : <Logo
          label={brand || value || title}
          model={value}
          image={images[value]}
        />}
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
          {clearable && !!value && <Pressable style={s.row} onPress={()=>choose("")}><Text style={{color:colors.blue}}>Clear selection</Text></Pressable>}
          {rows.map((v) => (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ checked: v === value }}
              style={s.row}
              onPress={() => choose(v)}
            >
              <View style={{ width: 50, alignItems: "center" }}>
                {icon?<MaterialCommunityIcons name={optionIcons?.[v]??icon} size={24}/>:<Logo label={brand || v} model={v} image={images[v]} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.label, { flex: undefined }]}>{v}</Text>
                {v === "iPhone 18" && (
                  <Text style={{ fontSize: 11, color: colors.muted }}>
                    18 Pro shown for reference
                  </Text>
                )}
              </View>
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
