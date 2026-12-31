import { getListingModels } from "../data/listingModels";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState, useDeferredValue, useMemo, useRef } from "react";
import { ChevronDown, MapPin } from "lucide-react-native";
import Animated, {
  FadeInDown,
  LinearTransition,
} from "react-native-reanimated";
import { DeviceField } from "./DeviceField";
import { areaSuggestions } from "./Places";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { sellerAreas } from "../data/listingDetails";
import { View, Text, TextInput, Keyboard } from "react-native";
import { Pressable } from "./TouchFeedback";
import {
  conditions,
  networks,
  delivery,
  storageChoices,
} from "../data/listingDetails";
import {
  productCatalogCategories,
  getProductCatalogBrands,
} from "../constants/productCatalog";
import { ui } from "./OrderKit";
export type Details = Record<string, string>;
const conditionIcons = {
 "New":"new-box",
 "Open box":"package-variant",
 "Excellent - Refurbished":"shield-star-outline",
 "Very good - Refurbished":"shield-check-outline",
 "Good - Refurbished":"wrench-check-outline",
 "Used":"history",
 "For parts or not working":"cellphone-off"
} as const;
const icons = {
  Condition: "tag-check-outline",
  Network: "signal",
  Storage: "harddisk",
  Delivery: "truck-outline",
  Category: "shape-outline",
  Brand: "domain",
  Model: "cellphone",
} as const;
function Area({
  value,
  select,
}: {
  value: string;
  select: (s: string) => void;
}) {
  const uid = useAuth().session?.user.id;
  const [history, save] = useState<string[]>([]),
    [open, show] = useState(false);
  const ref = useRef<TextInput>(null);
  useEffect(() => {
    let active = true;
    save([]);
    if (!uid) return;
    Promise.all([
      supabase
        .from("products")
        .select("area:listing_details->>Location")
        .eq("seller_id", uid)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("service_offers")
        .select("area:listing_details->>Location")
        .eq("owner_id", uid)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("shop_profiles")
        .select("operating_area")
        .eq("user_id", uid)
        .maybeSingle(),
      supabase.from("profiles").select("location").eq("id", uid).maybeSingle(),
    ])
      .then(([p, s, b, u]) => {
        if (active)
          save(
            sellerAreas(
              [...(p.data || []), ...(s.data || [])].map((x) => x.area),
              [b.data?.operating_area, u.data?.location],
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid]);
  const q = useDeferredValue(value.trim().toLowerCase());
  const options = useMemo(
    () =>
      open
        ? [
            ...new Set([
              ...history.filter((x) => x.toLowerCase().includes(q)),
              ...areaSuggestions(q),
            ]),
          ].slice(0, 6)
        : [],
    [history, q, open],
  );
  return (
    <View style={{ gap: 7 }}>
      <Text style={ui.title}>Location</Text>
      <Pressable
        onPress={() => {
          if (open) {
            ref.current?.blur();
            show(false);
          } else {
            ref.current?.focus();
            show(true);
          }
        }}
        style={{
          backgroundColor: "#f5f6f8",
          borderRadius: 18,
          paddingHorizontal: 16,
          minHeight: 60,
          gap: 16,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <MapPin size={24} />
        <TextInput
          accessibilityLabel="Town or area"
          style={{ flex: 1, fontFamily: "JakartaSemi", fontSize: 16 }}
          ref={ref}
          value={value}
          onChangeText={select}
          onFocus={() => show(true)}
          onBlur={() => show(false)}
          maxLength={70}
          placeholder="Town or area only"
        />
        <ChevronDown size={19} />
      </Pressable>
      {!open && !value && !!history.length && (
        <Pressable onPress={() => select(history[0])} style={{ padding: 8 }}>
          <Text style={ui.accent}>Suggested · {history[0]}</Text>
        </Pressable>
      )}
      {open && !!options.length && (
        <Animated.View
          entering={FadeInDown.duration(170)}
          layout={LinearTransition.duration(150)}
          style={{
            borderRadius: 18,
            backgroundColor: "#f5f6f8",
            paddingHorizontal: 16,
          }}
        >
          {options.map((x) => (
            <Pressable
              key={x}
              onPress={() => {
                select(x);
                show(false);
                Keyboard.dismiss();
              }}
              style={{
                minHeight: 46,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <MapPin size={18} />
              <Text style={[ui.meta, { flex: 1 }]}>{x}</Text>
            </Pressable>
          ))}
        </Animated.View>
      )}
    </View>
  );
}
export function ListingDetails({
  value: v,
  set,
  category,
  model,
  brand,
  service = false,
  auction = false,
}: {
  value: Details;
  set: (d: Details) => void;
  category?: string;
  model?: string;
  brand?: string;
  service?: boolean;
  auction?: boolean;
}) {
  const cat = category || v.Category || "",
    device = model ?? v.Model ?? "";
  const storage = storageChoices(device, brand ?? v.Brand, cat);
  function change(key: string, t: string) {
    const copy = { ...v, [key]: t };
    if (key === "Category") {
      delete copy.Brand;
      delete copy.Network;
    }
    if (["Brand", "Category"].includes(key)) delete copy.Model;
    if (["Brand", "Category", "Model"].includes(key)) {
      delete copy.Storage;
      delete copy.Network;
    }
    set(copy);
  }
  function row(key: keyof typeof icons, choices: string[], custom = false) {
    return (
      <View style={{ gap: 7 }}>
        <Text style={ui.title}>{key}</Text>
        {choices.length || custom ? (
          <DeviceField
            title={key}
            value={v[key] || ""}
            items={choices}
            icon={icons[key]}
            optionIcons={key==="Condition"?conditionIcons:undefined}
            custom={custom}
            clearable
            select={(t) => change(key, t)}
          />
        ) : (
          <View
            style={{
              padding: 16,
              borderRadius: 18,
              backgroundColor: "#f5f6f8",
              flexDirection: "row",
              alignItems: "center",
              gap: 16,
            }}
          >
            <MaterialCommunityIcons name={icons[key]} size={25} />
            <Text style={[ui.meta, { flex: 1 }]}>
              {v[key] ||
                (device
                  ? "No confirmed capacities for this model"
                  : "Choose a model first")}
            </Text>
          </View>
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 14, marginVertical: 14 }}>
      <Text style={ui.accent}>
        {service
          ? "Services · Request quote"
          : auction
            ? "Products · Auction"
            : "Products · Buy it now"}
      </Text>
      {service &&
        row(
          "Category",
          productCatalogCategories.map((x) => x.value),
        )}
      {service && cat && row("Brand", getProductCatalogBrands(cat))}
      {service &&
        v.Brand &&
        row(
          "Model",
          getListingModels(cat, v.Brand).map((m) => m.name),
          v.Brand==="Other" || !["phones","tablets","computers"].includes(cat),
        )}
      {!service && row("Condition", conditions)}
      {["phones", "tablets"].includes(cat) &&
        row(
          "Network",
          cat === "phones"
            ? networks.filter((x) => x !== "Wi-Fi only")
            : networks,
        )}
      {["phones", "tablets", "computers"].includes(cat) &&
        row("Storage", storage)}
      <Area
        key={useAuth().session?.user.id}
        value={v.Location || ""}
        select={(t) => change("Location", t)}
      />
      {row(
        "Delivery",
        service ? [...delivery, "On-site service", "Remote service"] : delivery,
      )}
    </View>
  );
}

export function ListingSummary({ details }: { details?: Details }) {
  if (!details) return null;
  const text = ["Condition", "Storage", "Network", "Location", "Delivery"]
    .map((key) => details[key])
    .filter(Boolean)
    .join(" · ");
  return text ? (
    <Text
      style={[ui.meta, { fontSize: 15, lineHeight: 22, marginVertical: 6 }]}
    >
      {text}
    </Text>
  ) : null;
}
