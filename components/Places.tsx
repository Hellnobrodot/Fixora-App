import {Dialog as Alert} from "./Dialogs"
import { closest } from "../data/nearby";
import { useEffect } from "react";
import { useMemo, useState, useDeferredValue } from "react";
import { Pressable } from "./TouchFeedback";
import {
  Modal,
  View,
  Text,
  TextInput,
  FlatList,

  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { MapPin, LocateFixed, Globe, Search } from "lucide-react-native";
import { Point } from "./geography";
import { colors } from "../constants/theme";
type Row = [string, string, number, number];
const countries: Record<
  string,
  [string, number, number]
> = require("../assets/nations.json");
const nations = Object.entries(countries)
  .map(([k, [name, x, y]]) => [name, k, x, y] as Row)
  .sort((a, b) => a[0].localeCompare(b[0]));
const normalize = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
let catalog: { row: Row; term: string }[] | undefined;
let directory: Row[] | undefined;
function places() {
  return (directory ??= [
    ...require("../assets/places.json"),
    ...require("../assets/ghana-places.json"),
  ]);
}
export function areaSuggestions(query: string) {
  if (!query.trim()) return [];
  const rows = find(query.trim());
  return [...new Set(rows.sort((a,b)=>Number(b[1]==="GH")-Number(a[1]==="GH")).map(row=>row[0]))];
}
function find(q: string) {
  if (!q) return nations;
  catalog ??= [...nations, ...places()].map((row) => ({
    row,
    term: normalize(row[0] + ", " + (countries[row[1]]?.[0] || row[1])),
  }));
  const words = normalize(q).split(/[, ]+/).filter(Boolean);
  return catalog
    .filter((c) => words.every((w) => c.term.includes(w)))
    .sort(
      (a, b) =>
        Number(b.term.startsWith(words[0])) -
        Number(a.term.startsWith(words[0])),
    )
    .slice(0, 120)
    .map((c) => c.row);
}
export function Places({
  select,
  title = "Add location",
}: {
  select: (label: string, p: Point) => void;
  title?: string;
}) {
  const [open, show] = useState(false),
    [query, type] = useState(""),
    [busy, lock] = useState(false);
  const q = useDeferredValue(query.trim());
  const [near, setNear] = useState<Row[]>([]),
    [finding, locating] = useState(false);
  useEffect(() => {
    if (!open) return;
    let current = true;
    locating(true);
    setNear([]);
    async function locate() {
      if (
        !(await Location.requestForegroundPermissionsAsync()).granted ||
        !current
      )
        return;
      const pos =
        (await Location.getLastKnownPositionAsync({
          maxAge: 60000,
          requiredAccuracy: 500,
        })) ||
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }));
      if (!current) return;
      const { latitude, longitude } = pos.coords;
      const list = closest(places(), latitude, longitude);
      setNear(list);
      const [r] = await Location.reverseGeocodeAsync({ latitude, longitude });
      const area = [
        ...new Set([r?.district || r?.subregion, r?.city].filter(Boolean)),
      ].join(", ");
      if (current && area)
        setNear([
          [area, r.isoCountryCode || r.country || "", latitude, longitude],
          ...list.filter((v) => normalize(v[0]) !== normalize(area)),
        ]);
    }
    locate()
      .catch(() => {})
      .finally(() => {
        if (current) locating(false);
      });
    return () => {
      current = false;
    };
  }, [open]);
  const rows = useMemo(() => (q ? find(q) : near), [q, near]);
  function done(name: string, p: Point) {
    show(false);
    type("");
    select(name, p);
  }
  async function lookup(gps: boolean) {
    lock(true);
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted)
        throw Error(
          "Permission denied. You can still search the built-in directory.",
        );
      const p = gps
        ? (
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            })
          ).coords
        : (await Location.geocodeAsync(query.trim()))[0];
      if (!p) throw Error("Try another street, city or landmark.");
      const r = (await Location.reverseGeocodeAsync(p).catch(() => []))[0];
      const label = gps
        ? [r?.district, r?.city, r?.country].filter(Boolean).join(", ")
        : query.trim();
      if (!label) throw Error("Choose a city or area manually.");
      done(label, p);
    } catch (e: any) {
      Alert.alert("Location unavailable", e.message);
    } finally {
      lock(false);
    }
  }
  function ask(gps: boolean) {
    Alert.alert(
      "Allow Brelap to access your location?",
      gps
        ? "Use your approximate location to suggest an area. Only the place name is added to your post or profile."
        : "Your device may need location permission for street search. Country and city search works without it.",
      [
        { text: "Not now", style: "cancel" },
        { text: "Continue", onPress: () => lookup(gps) },
      ],
    );
  }
  return (
    <>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          type("");
          show(true);
        }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 12,
          gap: 7,
        }}
      >
        <MapPin color={colors.blue} size={19} />
        <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 15 }}>
          {title}
        </Text>
      </Pressable>
      {open && (
        <Modal animationType="slide" onRequestClose={() => show(false)}>
          <SafeAreaView
            style={{ flex: 1, paddingHorizontal: 18, backgroundColor: "white" }}
          >
            <View
              style={{
                flexDirection: "row",
                paddingVertical: 16,
                alignItems: "center",
              }}
            >
              <Text style={{ fontWeight: "800", flex: 1, fontSize: 21 }}>
                Add location
              </Text>
              <Pressable onPress={() => show(false)}>
                <Text style={{ fontSize: 16 }}>Cancel</Text>
              </Pressable>
            </View>
            <View
              style={{
                backgroundColor: "#f2f3f5",
                borderRadius: 22,
                paddingHorizontal: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Search size={19} />
              <TextInput
                style={{ fontSize: 16, flex: 1, height: 48 }}
                placeholder="Country, city or street"
                value={query}
                onChangeText={type}
                onSubmitEditing={() => query.trim() && ask(false)}
              />
            </View>
            <Pressable
              disabled={busy}
              onPress={() => ask(true)}
              style={{ flexDirection: "row", gap: 12, paddingVertical: 18 }}
            >
              <LocateFixed size={20} color={colors.blue} />
              <Text
                style={{ fontSize: 16, color: colors.ink, fontWeight: "700" }}
              >
                {busy ? "Finding location…" : "Use current location"}
              </Text>
            </Pressable>
            {!!q && (
              <Pressable disabled={busy} onPress={() => ask(false)}>
                <Text style={{ fontSize: 16, paddingBottom: 16 }}>
                  Search device maps for “{q}”
                </Text>
              </Pressable>
            )}
            <Text
              style={{ fontWeight: "800", fontSize: 19, marginVertical: 10 }}
            >
              {q ? "Suggestions" : "Near you"}
            </Text>
            <FlatList
              key={q}
              keyboardShouldPersistTaps="handled"
              data={rows}
              keyExtractor={(r, i) => r[0] + i}
              ListEmptyComponent={
                <Text>
                  {q
                    ? "Try another spelling or use device maps."
                    : finding
                      ? "Finding nearby places…"
                      : "Search by city, area or country, or enable location for nearby places."}
                </Text>
              }
              ListFooterComponent={
                <Text style={{ padding: 16 }}>
                  Places by GeoNames (CC BY 4.0) · Countries by mledoze
                </Text>
              }
              renderItem={({ item: [city, code, latitude, longitude] }) => {
                const country = countries[code]?.[0] || code,
                  national = country === city,
                  Icon = national ? Globe : MapPin;
                return (
                  <Pressable
                    onPress={() =>
                      done(national ? city : city + ", " + country, {
                        latitude,
                        longitude,
                      })
                    }
                    style={{
                      flexDirection: "row",
                      gap: 14,
                      alignItems: "center",
                      paddingVertical: 13,
                      borderBottomWidth: 0.5,
                      borderColor: "#ddd",
                    }}
                  >
                    <View
                      style={{
                        padding: 12,
                        borderRadius: 28,
                        backgroundColor: "#f1f2f4",
                      }}
                    >
                      <Icon size={20} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 17, fontWeight: "600" }}>
                        {city}
                      </Text>
                      {!national && (
                        <Text style={{ fontSize: 15, color: "#50555c" }}>
                          {country}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                );
              }}
            />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
