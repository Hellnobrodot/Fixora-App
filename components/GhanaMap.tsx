import { draw } from "./mapProjection";
import { useEffect, useState } from "react";
import { Pressable } from "./TouchFeedback";
import {
  Text,
  View,
  Linking,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import Svg, { Path, Text as Label } from "react-native-svg";
import { FilledIcon as Ionicons } from "./FilledIcon";
import { GestureDetector, Gesture } from "react-native-gesture-handler";
import A, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { colors } from "../constants/theme";
import { type Point, tile, offset, inBounds } from "./geography";
const { VectorTile } = require("@mapbox/vector-tile"),
  Pbf = require("pbf");
let template = "";
const cache = new Map<string, any>();
async function load(z: number, x: number, y: number) {
  const id = z + "/" + x + "/" + y;
  if (cache.has(id)) return cache.get(id);
  const res = await fetch(
    template
      .replace("{z}", String(z))
      .replace("{x}", String(x))
      .replace("{y}", String(y)),
  );
  if (!res.ok) throw Error();
  const layers = new VectorTile(
    new Pbf(new Uint8Array(await res.arrayBuffer())),
  ).layers;
  if (cache.size >= 12) cache.delete(cache.keys().next().value!);
  cache.set(id, layers);
  return layers;
}
export function GhanaMap({
  point,
  onChange,
}: {
  point: Point;
  onChange: (p: Point) => void;
}) {
  const [zoom, setZoom] = useState(16),
    [pitch, setPitch] = useState(false),
    [width, setWidth] = useState(360);
  const [retry, reload] = useState(0),
    [busy, setBusy] = useState(true),
    [failed, setFailed] = useState(false);
  const [scene, setScene] = useState<ReturnType<typeof draw>>();
  const z = Math.min(14, zoom),
    scale = 512 * 2 ** (zoom - z);
  const dx = useSharedValue(0),
    dy = useSharedValue(0);
  const style = useAnimatedStyle((): import("react-native").ViewStyle => ({
    transform: [{ translateX: dx.value }, { translateY: dy.value }],
  }));
  useEffect(() => {
    let live = true;
    setBusy(true);
    setFailed(false);
    async function refresh() {
      if (!template) {
        const config = await (
          await fetch("https://tiles.openfreemap.org/planet")
        ).json();
        const url = config.tiles[0];
        if (!url.startsWith("https://tiles.openfreemap.org/")) throw Error();
        template = url;
      }
      const centre = tile(point, z),
        jobs = [];
      for (
        let x = Math.floor(centre.x - 180 / scale);
        x <= Math.floor(centre.x + 180 / scale);
        x++
      ) {
        for (
          let y = Math.floor(centre.y - 210 / scale);
          y <= Math.floor(centre.y + 250 / scale);
          y++
        ) {
          jobs.push(load(z, x, y).then((layers) => ({ x, y, layers })));
        }
      }
      const tiles = await Promise.all(jobs);
      if (live) setScene(draw(tiles, centre, scale, pitch, z));
    }
    refresh()
      .catch(() => {
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) {
          setBusy(false);
          dx.value = 0;
          dy.value = 0;
        }
      });
    return () => {
      live = false;
    };
  }, [point.latitude, point.longitude, zoom, pitch, retry]);
  function pan(x: number, y: number) {
    const p = offset(
      point,
      (-x * 360) / width / scale,
      (-y * 360) / width / scale / (pitch ? 0.65 : 1),
      z,
    );
    if (inBounds(p)) onChange(p);
    else {
      dx.value = withTiming(0);
      dy.value = withTiming(0);
    }
  }
  const drag = Gesture.Pan()
    .minDistance(4)
    .onUpdate((e) => {
      dx.value = e.translationX;
      dy.value = e.translationY;
    })
    .onEnd((e) => runOnJS(pan)(e.translationX, e.translationY))
    .onFinalize((_, ok) => {
      if (!ok) {
        dx.value = 0;
        dy.value = 0;
      }
    });
  const p = scene?.paths;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        aspectRatio: 360 / 264,
        backgroundColor: "#e5edf6",
        overflow: "hidden",
        borderRadius: 22,
      }}
    >
      <GestureDetector gesture={drag}>
        <A.View style={[StyleSheet.absoluteFill, style]}>
          {p && !failed && (
            <Svg width="100%" height="100%" viewBox="0 0 360 264">
              <Path d={p.water} fill="#95cafb" fillRule="evenodd" />
              <Path
                d={p.roads}
                fill="none"
                stroke="white"
                strokeWidth={zoom >= 16 ? 5 : 2}
              />
              <Path d={p.main} fill="none" stroke="#ffcf73" strokeWidth={6} />
              <Path d={p.wall} fill="#8b9eb7" />
              <Path
                d={p.roof}
                fill="#c1cfe2"
                stroke="#a4b7cf"
                strokeWidth={0.5}
              />
              {scene?.labels.map((l, i) => (
                <Label
                  key={i}
                  x={l.x}
                  y={l.y}
                  fontSize={10}
                  textAnchor="middle"
                  fill="#344a63"
                >
                  {l.text}
                </Label>
              ))}
            </Svg>
          )}
        </A.View>
      </GestureDetector>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          marginLeft: -19,
          marginTop: -37,
        }}
      >
        <Ionicons name="location" size={38} color={colors.blue} />
      </View>
      <Pressable
        style={[s.btn, { position: "absolute", top: 12, left: 12 }]}
        onPress={() => setPitch(!pitch)}
      >
        <Text style={s.txt}>{pitch ? "2D" : "3D"}</Text>
      </Pressable>
      <View style={{ position: "absolute", top: 12, right: 12, gap: 4 }}>
        {[1, -1].map((n) => (
          <Pressable
            key={n}
            style={s.btn}
            accessibilityLabel={n > 0 ? "Zoom in" : "Zoom out"}
            onPress={() => setZoom(Math.min(17, Math.max(8, zoom + n)))}
          >
            <Ionicons name={n > 0 ? "add" : "remove"} size={20} />
          </Pressable>
        ))}
      </View>
      {busy && (
        <ActivityIndicator
          style={{ position: "absolute", left: 18, top: 70 }}
        />
      )}
      {failed && (
        <Pressable
          onPress={() => reload(retry + 1)}
          style={[s.btn, { position: "absolute", left: 14, bottom: 30 }]}
        >
          <Text>Map unavailable · Retry</Text>
        </Pressable>
      )}
      <Text
        onPress={() => Linking.openURL("https://openfreemap.org/")}
        style={{
          position: "absolute",
          bottom: 0,
          right: 0,
          fontSize: 10,
          padding: 3,
          backgroundColor: "#ffffffdf",
        }}
      >
        OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  btn: {
    backgroundColor: "white",
    minWidth: 41,
    height: 41,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  txt: { fontWeight: "800", color: colors.blue },
});
