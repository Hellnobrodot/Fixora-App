import { Image, NativeModules } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
export const reactions = [
  {
    name: "Party",
    gif: require("../assets/reactions/Party.gif"),
    animation: () => require("../assets/reactions/Party.json"),
  },
  {
    name: "Love",
    gif: require("../assets/reactions/Love.gif"),
    animation: () => require("../assets/reactions/Love.json"),
  },
  {
    name: "Cowboy",
    gif: require("../assets/reactions/Cowboy.gif"),
    animation: () => require("../assets/reactions/Cowboy.json"),
  },
  {
    name: "Cool",
    gif: require("../assets/reactions/Cool.gif"),
    animation: () => require("../assets/reactions/Cool.json"),
  },
  {
    name: "Ghost",
    gif: require("../assets/reactions/Ghost.gif"),
    animation: () => require("../assets/reactions/Ghost.json"),
  },
  {
    name: "Laugh",
    gif: require("../assets/reactions/Laugh.gif"),
    animation: () => require("../assets/reactions/Laugh.json"),
  },
  {
    name: "Tears",
    gif: require("../assets/reactions/Tears.gif"),
    animation: () => require("../assets/reactions/Tears.json"),
  },
  {
    name: "Angry",
    gif: require("../assets/reactions/Angry.gif"),
    animation: () => require("../assets/reactions/Angry.json"),
  },
  {
    name: "Hug",
    gif: require("../assets/reactions/Hug.gif"),
    animation: () => require("../assets/reactions/Hug.json"),
  },
  {
    name: "Celebrate",
    gif: require("../assets/reactions/Celebrate.gif"),
    animation: () => require("../assets/reactions/Celebrate.json"),
  },
  {
    name: "Wave",
    gif: require("../assets/reactions/Wave.gif"),
    animation: () => require("../assets/reactions/Wave.json"),
  },
  {
    name: "Please",
    gif: require("../assets/reactions/Please.gif"),
    animation: () => require("../assets/reactions/Please.json"),
  },
  {
    name: "Dance",
    gif: require("../assets/reactions/Dance.gif"),
    animation: () => require("../assets/reactions/Dance.json"),
  },
  {
    name: "Wow",
    gif: require("../assets/reactions/Wow.gif"),
    animation: () => require("../assets/reactions/Wow.json"),
  },
  {
    name: "Quiet",
    gif: require("../assets/reactions/Quiet.gif"),
    animation: () => require("../assets/reactions/Quiet.json"),
  },
  {
    name: "Starstruck",
    gif: require("../assets/reactions/Starstruck.gif"),
    animation: () => require("../assets/reactions/Starstruck.json"),
  },
  {
    name: "Disguise",
    gif: require("../assets/reactions/Disguise.gif"),
    animation: () => require("../assets/reactions/Disguise.json"),
  },
  {
    name: "Genius",
    gif: require("../assets/reactions/Genius.gif"),
    animation: () => require("../assets/reactions/Genius.json"),
  },
  {
    name: "Clown",
    gif: require("../assets/reactions/Clown.gif"),
    animation: () => require("../assets/reactions/Clown.json"),
  },
];
export function Reaction({ index, size }: { index: number; size: number }) {
  const item = reactions[index],
    reduce = useReducedMotion();
  if (NativeModules.FixoraLiveEffects?.version >= 2) {
    const Player = require("lottie-react-native").default;
    return (
      <Player
        style={{ width: size, height: size }}
        source={item.animation()}
        autoPlay={!reduce}
        loop={!reduce}
        {...(reduce ? { progress: 0.4 } : {})}
      />
    );
  }
  return <Image source={item.gif} style={{ width: size, height: size }} />;
}
