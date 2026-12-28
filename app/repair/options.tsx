import { DeviceField } from "../../components/DeviceField";
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable } from "../../components/TouchFeedback";
import {
  ScrollView,
  Text,
  TextInput,
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../../constants/theme";
import { IconButton } from "../../components/IconButton";
import { getProductCatalogModels } from "../../constants/productCatalog";
import {
  brands,
  type Category,
  optionsFor,
  repairDetails,
  symptoms,
} from "../../constants/repairChoices";

export default function RepairOptions() {
  const router = useRouter();
  const q = useLocalSearchParams<{
    category?: string;
    brand?: string;
    model?: string;
    issue?: string;
    search?: string;
  }>();
  const [category, setCategory] = useState<Category>(
    (Object.prototype.hasOwnProperty.call(brands, q.category || "")
      ? q.category
      : "Phone") as Category,
  );
  const [brand, setBrand] = useState(
    q.brand || (category === "MacBook" ? "Apple" : ""),
  );
  const [other, setOther] = useState("");
  const [model, setModel] = useState(q.model || q.search || "");
  const [issue, setIssue] = useState(
    Object.prototype.hasOwnProperty.call(symptoms, q.issue || "")
      ? q.issue!
      : "",
  );
  const [choice, setChoice] = useState("");
  const [notes, setNotes] = useState("");
  const available = getProductCatalogModels(
    category === "Phone"
      ? "phones"
      : category === "Tablet"
        ? "tablets"
        : "computers",
    brand,
  ).filter((m) => !m.name.startsWith("Other"));
  const params = repairDetails(
    category,
    brand === "Other" ? other : brand,
    model,
    issue,
    choice,
    notes,
  );
  const reset = () => {
    setModel("");

    setOther("");
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.header}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={s.title}>
            {q.issue ? "Repair details" : "Choose your device"}
          </Text>
          <View style={{ width: 42 }} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          <Text style={s.label}>Device</Text>
          <DeviceField
            title="Device"
            items={Object.keys(brands)}
            value={category}
            select={(v) => {
              if (v === category) return;
              setCategory(v as Category);
              setBrand(v === "MacBook" ? "Apple" : "");
              reset();
              setChoice("");
            }}
          />
          <Text style={s.label}>Brand</Text>
          <DeviceField
            title="Brand"
            items={brands[category]}
            value={brand}
            select={(v) => {
              if (v !== brand) {
                setBrand(v);
                reset();
              }
            }}
          />
          {brand === "Other" && (
            <TextInput
              placeholder="Enter brand"
              placeholderTextColor={colors.muted}
              style={s.input}
              maxLength={50}
              value={other}
              onChangeText={setOther}
            />
          )}
          {!!brand && (
            <>
              <Text style={s.label}>Model</Text>
              <DeviceField
                title="Model"
                custom
                brand={brand}
                value={model}
                items={available.map((m) => m.name)}
                images={Object.fromEntries(
                  available.map((m) => [m.name, m.image]),
                )}
                select={setModel}
              />
            </>
          )}
          <Text style={s.label}>Issue</Text>
          <DeviceField
            title="Issue"
            items={Object.keys(symptoms)}
            value={issue}
            select={(v) => {
              if (issue !== v) {
                setIssue(v);
                setChoice("");
                setNotes("");
              }
            }}
          />
          {!!issue && (
            <>
              <Text style={s.label}>What best describes the problem?</Text>
              <DeviceField
                title="Symptom"
                items={optionsFor(issue, category)}
                value={choice}
                select={setChoice}
              />
              {(choice === "Swollen battery" ||
                issue === "Water damage" ||
                choice === "Screen lifting") && (
                <Text style={s.warning}>
                  Power off the device if safe. Avoid charging it or pressing on
                  the screen.
                </Text>
              )}
              <Text style={s.label}>
                Extra details{choice === "Other" ? "" : " (optional)"}
              </Text>
              <TextInput
                maxLength={500}
                value={notes}
                onChangeText={setNotes}
                placeholder="Tell the repairer anything useful…"
                placeholderTextColor={colors.muted}
                multiline
                style={[s.input, { minHeight: 76, textAlignVertical: "top" }]}
              />
            </>
          )}
        </ScrollView>
        <View style={s.footer}>
          {!params && (
            <Text style={s.hint}>
              {!brand || (brand === "Other" && !other.trim())
                ? "Choose a brand"
                : !model.trim()
                  ? "Enter the device model"
                  : !issue
                    ? "Choose an issue"
                    : !choice
                      ? "Choose the symptom"
                      : "Describe the problem"}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={!params}
            onPress={() =>
              params && router.push({ pathname: "/repair/repairers", params })
            }
            style={[s.cta, !params && { backgroundColor: colors.soft }]}
          >
            <Text style={[s.title, params ? s.white : { color: colors.muted }]}>
              Find repairers
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    justifyContent: "space-between",
    height: 54,
  },
  title: { fontFamily: "JakartaBold", fontSize: 16, color: colors.ink },
  body: { paddingHorizontal: 18, paddingBottom: 28, gap: 12 },
  label: {
    fontFamily: "JakartaBold",
    fontSize: 15,
    color: colors.ink,
    marginTop: 12,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: colors.soft,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    justifyContent: "center",
  },
  chipText: { fontFamily: "JakartaSemi", fontSize: 13, color: colors.ink },
  on: { backgroundColor: colors.blue },
  white: { color: "white" },
  link: { fontFamily: "JakartaBold", fontSize: 13, color: colors.blue },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 15,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
  },
  input: {
    fontSize: 15,
    color: colors.ink,
    padding: 13,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  warning: { color: "#B42318", fontSize: 14, lineHeight: 20 },
  hint: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 13,
    marginBottom: 10,
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  cta: {
    height: 52,
    backgroundColor: colors.blue,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
