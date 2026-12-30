import Svg, { Polyline } from "react-native-svg";
import { Image } from "./DeviceImage";
import { Dialog as Alert } from "./Dialogs";
import { Pressable } from "./TouchFeedback";
import { PanResponder, View, Text, Animated } from "react-native";
import { useRef, useState } from "react";
import { tile, offset, inBounds, type Point } from "./geography";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";

function StreetTile({ url, x, y }: { url: string; x: number; y: number }) {
  const [failed, set] = useState(false),
    [attempt, retry] = useState(0);
  const style = {
    position: "absolute" as const,
    left: x,
    top: y,
    width: 256,
    height: 256,
  };
  if (failed)
    return (
      <Pressable
        style={[style, { justifyContent: "center", alignItems: "center" }]}
        onPress={() => {
          retry(attempt + 1);
          set(false);
        }}
      >
        <Text>Retry map</Text>
      </Pressable>
    );
  return (
    <Image
      key={attempt}
      onError={() => set(true)}
      style={style}
      fadeDuration={0}
      source={{
        uri: url,
        headers: {
          "User-Agent":
            "Brelap/3 (com.fixora.standalone; https://github.com/Hellnobrodot/Fixora-App)",
        },
      }}
    />
  );
}
export function StreetMap({
  point,
  onChange,
  marker,
  trail,
}: {
  marker?: React.ReactNode;
  trail?: Point[];
  point: Point;
  onChange: (p: Point) => void;
}) {
  const [width, measure] = useState(0),
    [zoom, setZoom] = useState(15),
    drag = useRef(new Animated.ValueXY()).current;
  const { x, y } = tile(point, zoom);
  function select(dx: number, dy: number) {
    const next = offset(point, dx / 256, dy / 256, zoom);
    if (inBounds(next)) onChange(next);
    else Alert.alert("Choose a valid location");
  }
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => drag.setValue({ x: g.dx, y: g.dy }),
    onPanResponderTerminate: () => drag.setValue({ x: 0, y: 0 }),
    onPanResponderRelease: (e, g) => {
      drag.setValue({ x: 0, y: 0 });
      if (Math.hypot(g.dx, g.dy) < 5)
        select(
          e.nativeEvent.locationX - width / 2,
          e.nativeEvent.locationY - 140,
        );
      else select(-g.dx, -g.dy);
    },
  });
  const tiles = [];
  if (width)
    for (
      let a = Math.floor(x - width / 512);
      a <= Math.floor(x + width / 512);
      a++
    )
      for (
        let b = Math.floor(y - 140 / 256);
        b <= Math.floor(y + 140 / 256);
        b++
      ) {
        if (b < 0 || b >= 2 ** zoom) continue;
        const column = (a + 2 ** zoom) % 2 ** zoom;
        const url =
          "https://tile.openstreetmap.org/" +
          zoom +
          "/" +
          column +
          "/" +
          b +
          ".png";
        tiles.push(
          <StreetTile
            key={url}
            url={url}
            x={Math.round(width / 2 + (a - x) * 256)}
            y={Math.round(140 + (b - y) * 256)}
          />,
        );
      }
  return (
    <View
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={{
        height: 280,
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: colors.soft,
      }}
    >
      <Animated.View style={{ transform: drag.getTranslateTransform() }}>
        {tiles}
      </Animated.View>
      {marker && trail && trail.length > 1 && (
        <View style={{ position: "absolute", inset: 0 }} pointerEvents="none">
          <Svg width={width} height={280}>
            <Polyline
              points={trail
                .map((p) => {
                  const pt = tile(p, zoom);
                  return [
                    width / 2 + (pt.x - x) * 256,
                    140 + (pt.y - y) * 256,
                  ].join(",");
                })
                .join(" ")}
              fill="none"
              stroke={colors.blue}
              strokeWidth={4}
              strokeDasharray="7 5"
            />
          </Svg>
        </View>
      )}
      {marker ? (
        <View
          pointerEvents="none"
          style={{ position: "absolute", left: width / 2 - 21, top: 119 }}
        >
          {marker}
        </View>
      ) : (
        <>
          <View
            {...pan.panHandlers}
            style={{ position: "absolute", inset: 0 }}
          />
          <View
            pointerEvents="none"
            style={{ position: "absolute", left: width / 2 - 18, top: 106 }}
          >
            <FilledIcon name="location" color={colors.blue} size={36} />
          </View>
        </>
      )}
      <View
        style={{
          position: "absolute",
          right: 10,
          top: 12,
          borderRadius: 14,
          backgroundColor: "white",
        }}
      >
        {[1, -1].map((n) => (
          <Pressable
            key={n}
            accessibilityLabel={n > 0 ? "Zoom in" : "Zoom out"}
            onPress={() => setZoom(Math.max(6, Math.min(19, zoom + n)))}
            style={{
              width: 46,
              height: 46,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 24 }}>{n > 0 ? "+" : "−"}</Text>
          </Pressable>
        ))}
      </View>
      <Text
        style={{
          position: "absolute",
          bottom: 0,
          right: 0,
          backgroundColor: "white",
          fontSize: 12,
          padding: 3,
        }}
      >
        © OpenStreetMap contributors · openstreetmap.org/copyright
      </Text>
    </View>
  );
}
