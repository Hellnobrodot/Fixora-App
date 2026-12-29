import { NativeModules } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { Scene } from "./Scene";
// Use complete original Fixora scenes, retaining the hand, face and tool layers together.
const art = {
  shop: require("../design/lottie/shop.json"),
  services: require("../design/lottie/services.json"),
  alerts: require("../design/lottie/alerts.json"),
  manage: require("../design/lottie/manage.json"),
  classes: require("../design/lottie/classes.json"),
  followers: require("../design/lottie/followers.json"),
  saved: require("../design/lottie/saved.json"),
};
function gesture(source: any, part: string, via: number[][]) {
  const frames = [[0, 0], ...via, [0, 0]];
  return {
    ...source,
    layers: source.layers.map((layer: any) =>
      layer.nm !== part
        ? layer
        : {
            ...layer,
            ks: {
              ...layer.ks,
              p: {
                a: 1,
                k: frames.map(([x, y], i) =>
                  i === frames.length - 1
                    ? { t: source.op }
                    : {
                        t: (source.op * i) / (frames.length - 1),
                        s: [x, y, 0],
                        e: [...frames[i + 1], 0],
                        i: { x: 0.64, y: 1 },
                        o: { x: 0.36, y: 0 },
                      },
                ),
              },
            },
          },
    ),
  };
}
const scenes = {
  ...art,
  shop: gesture(art.shop, "Raised arm", [
    [10, -22],
    [-9, -16],
    [9, -22],
  ]),
  services: gesture(art.services, "Tool", [
    [-18, -28],
    [-6, 3],
    [-18, -25],
  ]),
  alerts: gesture(art.alerts, "Bell", [
    [16, -35],
    [-16, -42],
    [11, -28],
  ]),
};
export function StudioArt({
  name,
  size,
}: {
  name: keyof typeof scenes;
  size: number;
}) {
  const reduce = useReducedMotion();
  if (
    reduce ||
    !NativeModules.FixoraLiveEffects?.version ||
    NativeModules.FixoraLiveEffects.version < 2
  )
    return <Scene name={name} width={size} />;
  const Lottie = require("lottie-react-native").default;
  return (
    <Lottie
      style={{ width: size, height: size * 0.72, alignSelf: "center" }}
      source={scenes[name]}
      autoPlay
      loop
      speed={0.7}
    />
  );
}
