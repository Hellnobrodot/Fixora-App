import { Image } from "./DeviceImage";
import { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import A, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  interpolate,
  useReducedMotion,
  type SharedValue,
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
  const size = small ? 42 : 58;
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
function FloatingCard({
  mobile,
  network,
  width,
  phase,
}: {
  mobile: boolean;
  network?: string;
  width: number;
  phase: SharedValue<number>;
}) {
  const height = width / 1.586;
  const motion = useAnimatedStyle((): ViewStyle => {
    const t = mobile ? 1 - phase.value : phase.value;
    return {
      opacity: interpolate(t, [0, 0.34, 0.66, 1], [1, 1, 0, 0]),
      transform: [
        {
          translateY: interpolate(
            t,
            [0, 0.28, 0.55, 1],
            [0, 0, mobile ? -34 : 34, mobile ? -34 : 34],
          ),
        },
        { rotate: (mobile ? -5 : 5) + "deg" },
      ],
    };
  });
  return (
    <A.View
      style={[
        {
          position: "absolute",
          width,
          height,
          shadowColor: "#16377b",
          shadowOpacity: 0.24,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 9 },
          borderRadius: 16,
          backgroundColor: mobile ? "#101734" : "#103ab8",
          elevation: 6,
        },
        motion,
      ]}
    >
      <View
        style={{
          width,
          height,
          borderRadius: 16,
          overflow: "hidden",
          padding: width * 0.065,
          justifyContent: "space-between",
        }}
      >
        <Wash dark={mobile} />
        <View style={art.row}>
          <Text style={art.brand}>Fixora</Text>
          <Svg width={24} height={21} viewBox="0 0 24 21">
            {[0, 1, 2, 3].map((i) => (
              <Path
                key={i}
                d={`M${3 + i * 4} ${7 - i * 2} q${3 + i * 1.5} ${3.5 + i * 2} 0 ${7 + i * 4}`}
                fill="none"
                stroke="#fff"
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            ))}
          </Svg>
        </View>
        {mobile ? (
          <View style={{ alignSelf: "flex-start" }}>
            <ProviderIcon mobile name={network} />
          </View>
        ) : (
          <Svg width={36} height={26} viewBox="0 0 36 26">
            <Defs>
              <LinearGradient id="chip" x2="90%" y2="100%">
                <Stop stopColor="#fff5cd" />
                <Stop offset=".55" stopColor="#e3bc70" />
                <Stop offset="1" stopColor="#fff2bb" />
              </LinearGradient>
            </Defs>
            <Rect
              x=".5"
              y=".5"
              width="35"
              height="25"
              rx="5"
              fill="url(#chip)"
              stroke="#9c793b"
            />
            <Path
              d="M12 0v6l-3 3v8l3 3v6M24 0v6l3 3v8l-3 3v6M0 9h9m18 0h9M0 17h9m18 0h9M12 6h12M12 20h12"
              stroke="#957341"
              strokeWidth=".9"
              fill="none"
            />
          </Svg>
        )}
        <View style={art.row}>
          <Text style={art.caption}>
            {mobile ? "Mobile money" : "Bank card"}
          </Text>
          <Text style={art.mask}>•••• ••••</Text>
        </View>
      </View>
    </A.View>
  );
}
const art = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { fontFamily: "JakartaBold", fontSize: 17, color: "white" },
  caption: { fontFamily: "JakartaSemi", fontSize: 12, color: "white" },
  mask: { fontSize: 13, color: "white", letterSpacing: 1 },
});
export function WalletArt({ network }: { network?: string }) {
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const width = Math.min(264, (useWindowDimensions().width - 40) * 0.79);
  useEffect(() => {
    if (!reduced)
      phase.value = withRepeat(
        withTiming(1, { duration: 3400, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    return () => cancelAnimation(phase);
  }, [reduced, phase]);
  const top = useAnimatedStyle((): ViewStyle => ({
    transform: [
      { translateY: 7 * Math.sin(phase.value * Math.PI * 4) },
      { rotate: -20 + phase.value * 50 + "deg" },
    ],
  }));
  const low = useAnimatedStyle((): ViewStyle => ({
    transform: [
      { translateY: 6 * Math.cos(phase.value * Math.PI * 4) },
      { scaleX: 0.65 + 0.35 * Math.abs(Math.cos(phase.value * Math.PI * 4)) },
    ],
  }));
  return (
    <View
      pointerEvents="none"
      style={{
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: Math.ceil(width / 1.586) + 126,
        flexShrink: 0,
      }}
    >
      <FloatingCard width={width} phase={phase} mobile={false} />
      <FloatingCard width={width} phase={phase} mobile network={network} />
      <A.View
        style={[
          { position: "absolute", left: "61%", top: 11, elevation: 9 },
          top,
        ]}
      >
        <Coin />
      </A.View>
      <A.View
        style={[
          { position: "absolute", left: "17%", bottom: 15, elevation: 9 },
          low,
        ]}
      >
        <Coin small />
      </A.View>
    </View>
  );
}
