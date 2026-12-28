import Constants from "expo-constants";
import { useRef, useState, useEffect } from "react";
import { View, Platform, Pressable, Text, Linking, Alert } from "react-native";
import { type Point, inBounds } from "./geography";
import { colors } from "../constants/theme";
import { FilledIcon } from "./FilledIcon";
export const embedded =
  Platform.OS === "ios" ||
  (Platform.OS === "android" && !!Constants.expoConfig?.extra?.mapsEnabled);
export function DeviceMap({
  point,
  onChange,
  label,
  located,
}: {
  point: Point;
  onChange: (p: Point) => void;
  label: string;
  located: boolean;
}) {
  const ref = useRef<import("react-native-maps").default>(null);
  const [satellite, set] = useState(false);
  useEffect(() => {
    ref.current?.animateCamera({ center: point }, { duration: 380 });
  }, [point.latitude, point.longitude]);
  const coords = point.latitude + "," + point.longitude;
  const url =
    Platform.OS === "ios"
      ? "https://maps.apple.com/?q=" + encodeURIComponent(coords)
      : "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(
          located ? coords : label.trim() ? label + ", Ghana" : "Ghana",
        );
  if (!embedded)
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() =>
          Linking.openURL(url).catch(() =>
            Alert.alert("Unable to open Google Maps"),
          )
        }
        style={{
          flexDirection: "row",
          gap: 14,
          padding: 18,
          alignItems: "center",
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 18,
        }}
      >
        <FilledIcon name="map" size={34} color={colors.blue} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: "JakartaBold" }}>Open Google Maps</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: 4 }}>
            {located
              ? "Check this location before saving"
              : "Find the place, then enter its address or coordinates here."}
          </Text>
        </View>
      </Pressable>
    );
  const { default: Map, Marker } =
    require("react-native-maps") as typeof import("react-native-maps");
  return (
    <View style={{ height: 280, borderRadius: 18, overflow: "hidden" }}>
      <Map
        ref={ref}
        style={{ flex: 1 }}
        initialRegion={{
          ...point,
          latitudeDelta: 0.009,
          longitudeDelta: 0.009,
        }}
        mapType={satellite ? "hybrid" : "standard"}
        showsBuildings
        pitchEnabled
        onPress={(e) => {
          const p = e.nativeEvent.coordinate;
          if (inBounds(p)) onChange(p);
          else Alert.alert("Choose a location in Ghana");
        }}
      >
        <Marker coordinate={point} pinColor={colors.blue} />
      </Map>
      <View
        style={{
          position: "absolute",
          left: 12,
          top: 12,
          flexDirection: "row",
          gap: 8,
        }}
      >
        {["Street", "Satellite", "3D"].map((v, i) => (
          <Pressable
            key={v}
            style={{ padding: 10, borderRadius: 12, backgroundColor: "white" }}
            onPress={() => {
              set(i === 1);
              ref.current?.animateCamera({
                pitch: i === 2 ? 55 : 0,
                zoom: 17,
                altitude: 450,
              });
            }}
          >
            <Text>{v}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
