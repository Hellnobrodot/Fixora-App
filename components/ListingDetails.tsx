import { View, Text, TextInput, ScrollView } from "react-native";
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
  getProductCatalogModels,
} from "../constants/productCatalog";
import { ui } from "./OrderKit";
export type Details = Record<string, string>;
export function ListingDetails({
  value: v,
  set,
  category,
  model,
  service = false,
  auction = false,
}: {
  value: Details;
  set: (d: Details) => void;
  category?: string;
  model?: string;
  service?: boolean;
  auction?: boolean;
}) {
  const cat = category || v.Category || "",
    device = model || v.Model || "";
  const storage = storageChoices(device);
  function change(key: string, t: string) {
    const copy = { ...v, [key]: t };
    if (key === "Category") {
      delete copy.Brand;
      delete copy.Network;
    }
    if (["Brand", "Category"].includes(key)) delete copy.Model;
    if (["Brand", "Category", "Model"].includes(key)) delete copy.Storage;
    set(copy);
  }
  function row(key: string, choices: string[], custom = false) {
    return (
      <View style={{ gap: 7 }}>
        <Text style={ui.title}>{key}</Text>
        {!!choices.length && (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 7 }}
          >
            {choices.map((t) => (
              <Pressable
                key={t}
                onPress={() => change(key, t === v[key] ? "" : t)}
                style={{
                  padding: 11,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: t === v[key] ? "#215dea" : "#ccd2de",
                  backgroundColor: t === v[key] ? "#edf4ff" : "white",
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontFamily: "JakartaSemi",
                    color: t === v[key] ? "#215dea" : "#18253b",
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {custom && (
          <TextInput
            style={ui.field}
            placeholder={
              key === "Location"
                ? "Town or area only"
                : key === "Storage"
                  ? "Capacity on device, e.g. 256GB"
                  : key
            }
            maxLength={70}
            value={v[key] || ""}
            onChangeText={(t) => change(key, t)}
          />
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
          getProductCatalogModels(cat, v.Brand).map((m) => m.name),
          true,
        )}
      {!service && row("Condition", conditions)}
      {["phones", "tablets"].includes(cat) && row("Network", networks)}
      {["phones", "tablets", "computers"].includes(cat) &&
        row("Storage", storage, !storage.length)}
      {row("Location", [], true)}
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
