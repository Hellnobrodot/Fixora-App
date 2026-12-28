import {Image} from "./DeviceImage"
import { useEffect } from "react";
import { View, Text, StyleSheet, type ViewStyle, } from "react-native";
import A, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  interpolate,
  cancelAnimation,
  Easing,
} from "react-native-reanimated";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Rect,
  Circle,
  Path,
} from "react-native-svg";
import { FilledIcon } from "./FilledIcon";

const logos: Record<string, number> = {
  "Stanbic Bank": require("../assets/payments/stanbicbank.com.gh.png"),
  "First Atlantic Bank": require("../assets/payments/firstatlanticbank.com.gh.png"),
  "Bank of Africa": require("../assets/payments/boaghana.com.png"),
  "Absa Bank Ghana": require("../assets/payments/absa.com.gh.png"),
  PalmPay: require("../assets/payments/palmpay.com.png"),
  OPay: require("../assets/payments/opayweb.com.png"),
  "Access Bank": require("../assets/payments/accessbankplc.com.png"),
  Kuda: require("../assets/payments/kuda.com.png"),
  GTBank: require("../assets/payments/gtbank.com.png"),
  "MoMo PSB": require("../assets/payments/momo.png"),
  "Guaranty Trust Bank": require("../assets/payments/gtbank.com.png"),
  "Zenith Bank": require("../assets/payments/zenithbank.com.gh.png"),
  "Universal Merchant Bank": require("../assets/payments/myumbbank.com.png"),
  UBA: require("../assets/payments/ubaghana.com.png"),
  "Standard Chartered": require("../assets/payments/sc.com.png"),
  "Société Générale Ghana": require("../assets/payments/societegenerale.com.gh.png"),
  OmniBSIC: require("../assets/payments/omnibsic.com.gh.png"),
  "Fidelity Bank": require("../assets/payments/fidelitybank.com.gh.png"),
  Ecobank: require("../assets/payments/ecobank.com.png"),
  "Consolidated Bank Ghana": require("../assets/payments/cbg.com.gh.png"),
  CalBank: require("../assets/payments/calbank.net.png"),
  ADB: require("../assets/payments/agricbank.com.png"),
  "MTN MoMo": require("../assets/payments/momo.png"),
  "Telecel Cash": require("../assets/payments/telecel.png"),
  "AT Money": require("../assets/payments/at.png"),
};
export function ProviderIcon({
  name,
  mobile,
}: {
  name?: string;
  mobile: boolean;
}) {
  return (
    <View
      style={{
        width: 50,
        height: 38,
        borderRadius: 11,
        backgroundColor: "#f4f7ff",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {name && logos[name] ? (
        <Image
          source={logos[name]}
          resizeMode="contain"
          style={{ width: 44, height: 32 }}
        />
      ) : (
        <FilledIcon
          name={mobile ? "phone-portrait" : "card"}
          size={23}
          color="#2156be"
        />
      )}
    </View>
  );
}
export function Wash({
  hero = false,
  dark = false,
}: {
  hero?: boolean;
  dark?: boolean;
}) {
  const palette = hero
    ? ["#c3e1ff", "#eef5ff", "#ffffff"]
    : dark
      ? ["#101734", "#213473", "#536ab5"]
      : ["#103ab8", "#287afa", "#7ccfff"];
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient
          id="surface"
          x1="0%"
          y1="0%"
          x2={hero ? "0%" : "95%"}
          y2="100%"
        >
          {palette.map((c, i) => (
            <Stop key={c} offset={i / 2} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#surface)" />
      {!hero &&
        Array.from({ length: 8 }, (_, i) => (
          <Circle
            key={i}
            cx="96%"
            cy="110%"
            r={62 + i * 13}
            stroke="#ffffff33"
            strokeWidth={1.5}
            fill="none"
          />
        ))}
    </Svg>
  );
}
function Coin({ small = false }: { small?: boolean }) {
  const size = small ? 55 : 74;
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80">
      <Defs>
        <LinearGradient id="silver" x2="80%" y2="100%">
          <Stop stopColor="#99b3d5" />
          <Stop offset=".45" stopColor="#fff" />
          <Stop offset="1" stopColor="#aac6ed" />
        </LinearGradient>
      </Defs>
      <Circle cx={40} cy={43} r={36} fill="#6d8cb8" />
      <Circle
        cx={40}
        cy={38}
        r={36}
        fill="url(#silver)"
        stroke="white"
        strokeWidth={2}
      />
      <Circle
        cx={40}
        cy={38}
        r={29}
        stroke="#a5bddd"
        strokeWidth={2}
        fill="none"
      />
      <Path
        d="M29 56V21H54V29H38V36H50V44H38V56Z"
        fill="#7797c8"
        stroke="white"
      />
    </Svg>
  );
}
function FloatingCard({ back = false }: { back?: boolean }) {
  const phase = useSharedValue(0);
  useEffect(() => {
    phase.value = withRepeat(
      withTiming(1, { duration: 4300, easing: Easing.linear }),
      -1,
      true,
    );
    return () => cancelAnimation(phase);
  }, [phase]);
  const motion = useAnimatedStyle((): ViewStyle => {
    const t = interpolate(phase.value, [0, 0.26, 0.74, 1], [0, 0, 1, 1]);
    const p = back ? 1 - t : t;
    return {
      zIndex: p < 0.5 ? 2 : 1,
      transform: [
        { translateX: 25 - 54 * p },
        {
          translateY: 8 + 38 * p + (back ? -1 : 1) * 48 * Math.sin(Math.PI * t),
        },
        { rotate: 12 - 20 * p + "deg" },
        { scale: 1 - 0.1 * p },
      ],
    };
  });
  const float = useAnimatedStyle((): ViewStyle => ({
    transform: [
      { translateY: 10 * Math.sin(phase.value * Math.PI * 4) },
      { rotate: -30 + phase.value * 48 + "deg" },
    ],
  }));
  const spin = useAnimatedStyle((): ViewStyle => ({
    transform: [
      { translateY: -8 * Math.sin(phase.value * Math.PI * 4) },
      { scaleX: 0.55 + 0.4 * Math.abs(Math.cos(phase.value * Math.PI * 3)) },
      { rotate: "30deg" },
    ],
  }));
  return (
    <A.View
      style={[
        { position: "absolute", width: "73%", aspectRatio: 1.65 },
        motion,
      ]}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 20,
          overflow: "hidden",
          padding: 18,
          justifyContent: "space-between",
        }}
      >
        <Wash dark={back} />
        <Text
          style={{ color: "white", fontFamily: "JakartaBold", fontSize: 20 }}
        >
          Fixora
        </Text>
        <Text
          style={{
            color: "white",
            fontFamily: "JakartaSemi",
            letterSpacing: 1,
          }}
        >
          {back ? "Mobile money" : "Bank card"}
        </Text>
      </View>
      <A.View style={[{ position: "absolute", right: 20, top: -38 }, float]}>
        <Coin />
      </A.View>
      <A.View style={[{ position: "absolute", right: "38%", top: 12 }, spin]}>
        <Coin small />
      </A.View>
    </A.View>
  );
}
export function WalletArt() {
  return (
    <View
      accessible={false}
      style={{
        width: "100%",
        maxWidth: 320,
        aspectRatio: 1.22,
        alignSelf: "center",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <FloatingCard back />
      <FloatingCard />
    </View>
  );
}
