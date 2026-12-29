import { Image, NativeModules } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

// Adapted from the Customer and Technician layers in design/lottie/fixora1.json.
// Append only so persisted sticker indices keep their meaning.
const characters = [
  {
    name: "Hi there!",
    animation: () => require("../assets/characters/Hello.json"),
    still: require("../assets/characters/Hello.png"),
  },
  {
    name: "Much love",
    animation: () => require("../assets/characters/Heart.json"),
    still: require("../assets/characters/Heart.png"),
  },
  {
    name: "Double peace",
    animation: () => require("../assets/characters/Victory.json"),
    still: require("../assets/characters/Victory.png"),
  },
  {
    name: "Oops!",
    animation: () => require("../assets/characters/Oops.json"),
    still: require("../assets/characters/Oops.png"),
  },
  {
    name: "Dozing off",
    animation: () => require("../assets/characters/Sleepy.json"),
    still: require("../assets/characters/Sleepy.png"),
  },
  {
    name: "In the groove",
    animation: () => require("../assets/characters/Groove.json"),
    still: require("../assets/characters/Groove.png"),
  },
];

export const characterNames: string[] = characters.map(item => item.name);

export function Character({ index, size }: { index: number; size: number }) {
  const reduce = useReducedMotion();
  const item = characters[index];
  if (!item) return null;
  const style = { width: size, height: size };
  if (!reduce && NativeModules.FixoraLiveEffects?.version >= 2) {
    const Player = require("lottie-react-native").default;
    return (
      <Player accessibilityLabel={item.name} style={style}
        source={item.animation()} autoPlay loop />
    );
  }
  return <Image accessibilityLabel={item.name} style={style} source={item.still} />;
}
