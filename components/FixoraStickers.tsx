import {Character,characterNames} from "./CharacterPack"
import {Reaction,reactions} from "./ReactionPack"
import {Image} from "./DeviceImage"
import React, { useContext, useEffect, useState } from "react";
import {  Text, View, type ImageSourcePropType, type ViewStyle, type ImageStyle } from "react-native";
import { NavigationContext } from "@react-navigation/native";
import Animated, {
  cancelAnimation, Easing, interpolate, useAnimatedStyle,
  useReducedMotion, useSharedValue, withRepeat, withTiming,
} from "react-native-reanimated";
import {
  Angry, BellRing, BookOpen, Camera, CheckCheck, CircleHelp, Coffee,
  Droplets, Flame, Gamepad2, Heart, Laugh, Lock, MessageCircle, Moon,
  Music, PartyPopper, Pizza, Popcorn, Search, Smartphone, Sparkles, Star,
  ThumbsUp, WifiOff, Wrench, Zap, type LucideIcon,
} from "lucide-react-native";
import { Scene } from "./Scene";

const expressions = {
  joy: [0, 10, 11, 12, 13, 14, 14, 14, 14, 13, 12, 11, 10, 0],
  sad: [0, 15, 16, 17, 18, 19, 19, 19, 19, 18, 17, 16, 15, 0],
  hide: [0, 20, 21, 22, 23, 24, 24, 24, 24, 23, 22, 21, 20, 0],
  peek: [24, 23, 22, 21, 20, 3, 3, 5, 6, 8, 9, 9, 20, 22, 23, 24],
  watch: [3, 3, 3, 4, 5, 6, 7, 8, 9, 9, 9, 2, 1, 0],
  blink: [0, 1, 2, 1, 0, 10, 12, 14, 14, 14, 12, 10, 0],
};

type Art =
  | { avatar: ImageSourcePropType }
  | { expression: keyof typeof expressions }
  | { scene: React.ComponentProps<typeof Scene>["name"] };

const motions = {
  // Vertical displacement, rotation and scale at matching beats.
  laugh: [[0,-5,0,-4,0,-2,0], [0,-8,2,7,-3,3,0], [1,1.05,.96,1.04,.98,1,1]],
  rage: [[0,-2,-2,-2,-2,-2,0], [0,-8,8,-8,8,-5,0], [1,1.03,1.06,1.08,1.06,1.03,1]],
  sway: [[0,-2,-3,-2,0], [0,-9,0,9,0], [1,1,1.04,1,1]],
  float: [[0,-2,-4,-2,0], [0,-3,-4,-3,0], [1,1.01,1.02,1.01,1]],
  pop: [[0,2,-6,-2,0], [0,-4,6,-2,0], [1,.91,1.07,.98,1]],
  nod: [[0,3,0,3,0], [0,4,0,4,0], [1,.96,1,.96,1]],
};
type Reaction = [string, Art, LucideIcon, string, keyof typeof motions];
const blue = "#1556D8", red = "#C72646", violet = "#6736C8",
  green = "#00765F", amber = "#A64508", navy = "#172957";

// IDs are persisted in chat. Append new reactions without reordering these.
const pack: Reaction[] = [
  ["HAHA!", { avatar: require("../assets/identities/avatar0.jpg") }, Laugh, blue, "laugh"],
  ["Seriously?", { avatar: require("../assets/identities/avatar1.jpg") }, CircleHelp, navy, "sway"],
  ["Vibing", { avatar: require("../assets/identities/avatar2.jpg") }, Music, green, "sway"],
  ["Receipts!", { avatar: require("../assets/identities/avatar3.jpg") }, BookOpen, red, "pop"],
  ["Fuming!", { avatar: require("../assets/identities/avatar4.jpg") }, Angry, red, "rage"],
  ["Lunch break", { avatar: require("../assets/identities/avatar5.jpg") }, Pizza, green, "nod"],
  ["Game on", { avatar: require("../assets/identities/avatar6.jpg") }, Gamepad2, blue, "pop"],
  ["Hmm…", { avatar: require("../assets/identities/avatar7.jpg") }, CircleHelp, amber, "float"],
  ["So tired", { avatar: require("../assets/identities/avatar8.jpg") }, Coffee, violet, "float"],
  ["You did it!", { avatar: require("../assets/identities/avatar9.jpg") }, PartyPopper, blue, "laugh"],
  ["Selfie!", { avatar: require("../assets/identities/avatar10.jpg") }, Camera, green, "sway"],
  ["Zzz…", { avatar: require("../assets/identities/avatar11.jpg") }, Moon, violet, "float"],
  ["My move", { avatar: require("../assets/identities/avatar12.jpg") }, Zap, amber, "nod"],
  ["Go on…", { avatar: require("../assets/identities/avatar13.jpg") }, Popcorn, green, "sway"],
  ["On it!", { avatar: require("../assets/identities/avatar14.jpg") }, Wrench, blue, "nod"],
  ["Hey!", { avatar: require("../assets/identities/avatar15.jpg") }, Sparkles, violet, "pop"],
  ["Love it!", { expression: "joy" }, Heart, red, "pop"],
  ["Sorry", { expression: "sad" }, Droplets, blue, "nod"],
  ["Can't look", { expression: "hide" }, Lock, violet, "sway"],
  ["Peekaboo", { expression: "peek" }, Star, amber, "pop"],
  ["Who, me?", { expression: "watch" }, CircleHelp, blue, "float"],
  ["You're fire", { expression: "blink" }, Flame, red, "laugh"],
  ["Fixing it", { scene: "repair" }, Smartphone, blue, "nod"],
  ["Typing…", { scene: "chat" }, MessageCircle, violet, "float"],
  ["Delivered!", { scene: "orders" }, CheckCheck, green, "pop"],
  ["No signal", { scene: "offline" }, WifiOff, red, "rage"],
  ["Ping!", { scene: "alerts" }, BellRing, amber, "sway"],
  ["At work", { scene: "services" }, Wrench, blue, "nod"],
  ["Checking", { scene: "search" }, Search, violet, "sway"],
  ["All good", { scene: "following" }, ThumbsUp, green, "pop"],
];

export const stickerNames: string[] = pack.map(([name]) => name).concat(reactions.map(r=>r.name),characterNames);

export function FixoraSticker({ index, small = false }: { index: number; small?: boolean }) {
  if(index>=pack.length && reactions[index-pack.length])return <Reaction index={index-pack.length} size={small?62:124}/>
 const offset=index-pack.length-reactions.length;
 if(offset>=0&&characterNames[offset])return <Character index={offset} size={small?62:124}/>
 return <Classic index={index} small={small}/>
}
function Classic({index,small}:{index:number;small:boolean}){
  const [name, art, Icon, color, motion] = pack[index] ?? pack[0];
  const size = small ? 62 : 124;
  const unit = size / 100;
  const nav = useContext(NavigationContext);
  const [focused, setFocused] = useState(nav?.isFocused() ?? true);
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (!nav) return;
    const on = nav.addListener("focus", () => setFocused(true));
    const off = nav.addListener("blur", () => setFocused(false));
    return () => { on(); off(); };
  }, [nav]);

  useEffect(() => {
    phase.value = 0;
    if (focused && !reduced) {
      phase.value = withRepeat(withTiming(1, {
        duration: motion === "rage" ? 1250 : motion === "float" ? 2600 : 1850,
        easing: Easing.linear,
      }), -1);
    }
    return () => cancelAnimation(phase);
  }, [phase, focused, reduced, motion]);

  const [lift, tilt, scale] = motions[motion];
  const beats = lift.map((_, i) => i / (lift.length - 1));
  const body = useAnimatedStyle((): ViewStyle => {
    // Leave a short rest between gestures.
    const t = Math.min(1, phase.value * (motion === "rage" ? 2 : 1.35));
    return { transform: [
      { translateY: unit * interpolate(t, beats, lift) },
      { rotate: interpolate(t, beats, tilt) + "deg" },
      { scale: interpolate(t, beats, scale) },
    ] };
  });
  const badge = useAnimatedStyle((): ViewStyle => ({
    transform: [
      { rotate: interpolate(phase.value, [0,.25,.5,1], [12,-18,12,12]) + "deg" },
      { scale: interpolate(phase.value, [0,.15,.27,.45,1], [1,.8,1.18,1,1]) },
    ],
  }));
  const frames = "expression" in art ? expressions[art.expression] : null;
  const side = Math.round(80 * unit);
  const sprite = useAnimatedStyle((): ImageStyle => {
    const frame = frames?.[Math.floor((reduced ? .5 : phase.value) * frames.length) % frames.length] ?? 0;
    return { transform: [
      { translateX: -(frame % 5) * side },
      { translateY: -Math.floor(frame / 5) * side },
    ] };
  });

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={name}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{
        width: side, height: side, marginBottom: 9 * unit,
        alignItems: "center", justifyContent: "center",
      }, body]}>
        {"avatar" in art ? (
          <Image source={art.avatar} fadeDuration={0} style={{
            width: "94%", height: "94%", borderRadius: unit * 28,
            borderColor: "white", borderWidth: unit * 3, transform: [{rotate: "-6deg"}],
          }} />
        ) : "scene" in art ? (
          <View style={{
            width: size * .94, height: side * .84, backgroundColor: "white",
            borderRadius: unit * 24, overflow: "hidden", justifyContent: "center",
          }}>
            <Scene name={art.scene} width={Math.round(size * .94)} />
          </View>
        ) : (
          <View style={{ width: side, height: side, overflow: "hidden" }}>
            <Animated.Image source={require("../assets/flame.webp")} resizeMode="stretch"
              fadeDuration={0} style={[{ width: side * 5, height: side * 5 }, sprite]} />
          </View>
        )}
      </Animated.View>
      <Animated.View style={[{
        position: "absolute", top: unit * 3, right: unit * 2,
        width: unit * 28, height: unit * 28, borderRadius: unit * 14,
        backgroundColor: color, borderColor: "white", borderWidth: unit * 2,
        alignItems: "center", justifyContent: "center",
      }, badge]}>
        <Icon size={17 * unit} strokeWidth={2.6} color="white" />
      </Animated.View>
      <View style={{
        position: "absolute", bottom: unit * 2, maxWidth: "100%",
        backgroundColor: color, borderColor: "white", borderWidth: 2 * unit,
        paddingHorizontal: 6 * unit, paddingVertical: 2 * unit,
        borderRadius: unit * 10, transform: [{ rotate: "-4deg" }],
      }}>
        <Text numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false}
          style={{ color: "white", fontWeight: "900", fontSize: unit * 14, lineHeight: unit * 17,
            includeFontPadding: false, textAlign: "center" }}>
          {name}
        </Text>
      </View>
    </View>
  );
}
