import LottieView from "lottie-react-native";
import { Image as NativeImage } from "react-native";
import Svg, { Path } from "react-native-svg";
import { View } from "react-native";
import { Image } from "./DeviceImage";
import { useState } from "react";

import { Logo } from "./DeviceField";
const photos: Record<string, number> = {
  "All phone repairs": require("../assets/devices/phone-product.png"),
  "Laptop repairs": require("../assets/devices/laptop-product.png"),
  "Tablet repairs": require("../assets/devices/tablet-product.png"),
  "Accessories & setup": require("../assets/devices/accessories-product.png"),
  "MacBook repair": require("../assets/devices/macbook.jpg"),
  "iPad repair": require("../assets/devices/tablet.jpg"),
  "Factory locked phone · Carrier unlocking (proof of ownership required)": require("../assets/devices/phone.png"),
};
export const templates = [
  "All phone repairs",
  "Samsung repairs",
  "Apple repairs",
  "Laptop repairs",
  "Tablet repairs",
  "Accessories & setup",
  "Screen replacement",
  "Battery replacement",
  "Charging port repair",
  "Camera replacement",
  "Water damage assessment",
  "Speaker repair",
  "Apple Account sign-in help",
  "Data transfer",
  "Laptop keyboard replacement",
  "SSD upgrade",
  "Screen protector installation",
  "Device diagnostics",
  "Phone glass repair",
  "OLED replacement",
  "Touchscreen calibration",
  "Back glass repair",
  "Motherboard repair",
  "Micro soldering",
  "Power button repair",
  "Charging IC replacement",
  "Battery health check",
  "Laptop fan cleaning",
  "MacBook repair",
  "Laptop hinge repair",
  "RAM upgrade",
  "Laptop thermal paste replacement",
  "Network fixing",
  "Factory locked phone · Carrier unlocking (proof of ownership required)",
  "SIM reader repair",
  "eSIM setup",
  "Mobile signal diagnostics",
  "Official Apple Account recovery (proof of ownership required)",
  "Apple ID recovery",
  "Account security setup",
  "Camera lens repair",
  "Front camera repair",
  "CCTV setup",
  "Headphone repair",
  "AirPods repair",
  "Microphone replacement",
  "Bluetooth pairing",
  "iPad repair",
  "Tablet digitizer repair",
  "Stylus pairing",
  "Console repair",
  "Controller stick drift repair",
  "PlayStation HDMI repair",
  "Xbox repair",
  "Wi-Fi setup",
  "Router installation",
  "Mesh network setup",
  "Smart TV setup",
  "Data recovery",
  "Device backup",
  "Phone migration",
  "Android setup",
  "Software update",
  "Windows installation",
  "Virus removal",
  "Printer setup",
  "Official carrier unlock request",
  "Samsung account recovery with proof of ownership",
  "Google account recovery guidance",
  "Apple activation support with purchase receipt",
  "Account recovery contact setup",
  "Security key setup",
  "Passkey registration",
  "Android security patch installation",
  "Encrypted backup setup",
  "Data restore from backup",
  "iPad battery service",
  "Tablet charging port repair",
  "Tablet speaker replacement",
  "Laptop screen cable replacement",
  "Laptop trackpad repair",
  "Laptop USB-C port repair",
  "Laptop webcam repair",
  "Laptop battery replacement",
  "Laptop BIOS update",
  "Laptop speaker replacement",
  "MacBook display diagnostics",
  "MacBook data migration",
  "Desktop RAM upgrade",
  "Desktop power supply testing",
  "SSD health diagnostics",
  "Printer roller replacement",
  "Printer network configuration",
  "Router firmware update",
  "Wi-Fi coverage assessment",
  "Wi-Fi guest network setup",
  "Router password reset",
  "Smart TV HDMI diagnostics",
  "Smart TV software update",
  "Console fan cleaning",
  "Console storage expansion",
  "Controller battery replacement",
  "Controller button repair",
  "Headphone cable replacement",
  "Bluetooth speaker battery service",
  "Earbuds charging case repair",
  "CCTV recorder installation",
  "CCTV camera alignment",
  "Camera sensor cleaning",
  "Camera focus diagnostics",
  "Camera ribbon cable replacement",
  "SIM activation assistance",
  "eSIM migration",
  "Dual SIM setup",
  "Display colour calibration",
  "USB power diagnostics",

  ...[
    "AT&T",
    "Orange",
    "Vodafone",
    "T-Mobile",
    "MTN",
    "Telecel",
    "Airtel",
    "Verizon",
  ].flatMap((c) => ["Network unlocking · " + c, "Network fixing · " + c]),
];
// Brand paths from Simple Icons 13
const logos: Record<string, string> = {
  Verizon: "M18.302 0H22v.003L10.674 24H7.662L2 12h3.727l3.449 7.337z",
  Airtel:
    "M7.137 23.862c.79 0 1.708-.19 2.751-.554 1.55-.538 2.784-1.281 3.986-2.009l.316-.205a29.733 29.733 0 0 0 3.764-2.72 16.574 16.574 0 0 0 5.457-7.529c.395-1.138.949-3.384.268-5.487a7.117 7.117 0 0 0-2.862-3.749c-.158-.126-1.898-1.47-5.203-1.47-3.005 0-6.31 1.107-9.806 3.32l-.11.08-.317.205a20.133 20.133 0 0 0-2.309 1.693C1.585 6.813-.091 9.106.004 11.067c.031.79.427 1.534 1.075 2.008a3.472 3.472 0 0 0 2.214.68c1.803 0 3.765-.948 5.109-1.74l.253-.157.696-.443.237-.158c1.898-1.234 3.875-2.515 6.105-3.258a5.255 5.255 0 0 1 1.55-.285 3.163 3.163 0 0 1 .664.08 2.112 2.112 0 0 1 1.47 1.106c.523 1.012.396 2.61-.316 4.08a17.871 17.871 0 0 1-4.887 5.836 19.488 19.488 0 0 1-3.194 2.215l-.095.031a9.634 9.634 0 0 1-1.471.696l-.08.032-.41.158c-2.23.57-.87-1.329-.87-1.329.474-.537.98-1.028 1.518-1.502.316-.269.633-.554.933-.854l.064-.063c.395-.38.933-.902.901-1.645-.047-.98-1.075-1.582-2.056-1.613h-.063c-.95 0-1.819.522-2.404.98a7.27 7.27 0 0 0-1.598 1.74c-.6.901-1.85 3.226-.632 5.077.49.743 1.313 1.123 2.42 1.123z",
  "AT&T":
    "M4.584 21.438a12.077 12.077 0 0 0 7.349 2.495 12 12 0 0 0 7.887-2.967c-.944.607-3.64 2.023-7.887 2.023-3.708 0-6.068-.81-7.349-1.55m8.158.606c2.966 0 6.202-.809 8.09-2.427.539-.405 1.01-1.011 1.483-1.753.27-.472.539-1.011.741-1.483-1.82 2.63-7.011 4.315-12.404 4.315-3.776 0-7.888-1.214-9.506-3.573 1.483 3.236 6 4.92 11.596 4.92m-3.236-5.257C3.37 16.787.472 13.955 0 12c0 .674.067 1.483.202 2.09.068.27.27.674.607 1.079 1.483 1.55 5.191 3.707 11.595 3.707 8.697 0 10.72-2.898 11.124-3.842.27-.674.472-1.888.472-2.967v-.674c-.607 2.292-8.022 5.394-14.494 5.394m-8.427-9.91C.742 7.55.337 8.763.202 9.37c-.067.27 0 .404.068.607.741 1.55 4.45 4.044 13.078 4.044 5.259 0 9.371-1.28 10.045-3.64.135-.404.135-.876 0-1.483-.202-.674-.472-1.483-.809-2.09.068 3.101-8.562 5.124-12.944 5.124-4.719 0-8.696-1.888-8.696-4.248.067-.337.135-.606.135-.809M19.82 3.034c.068.067.068.135.068.27 0 1.348-4.045 3.64-10.517 3.64-4.787 0-5.663-1.753-5.663-2.9 0-.404.135-.808.472-1.213-.607.607-1.146 1.147-1.686 1.82-.202.27-.337.54-.337.675 0 2.36 5.865 3.977 11.259 3.977 5.797 0 8.427-1.887 8.427-3.573 0-.606-.203-.943-.81-1.618a17.301 17.301 0 0 0-1.213-1.078m-1.753-1.281A11.794 11.794 0 0 0 11.933.067C9.64.067 7.55.674 5.73 1.82c-.539.27-.876.54-.876.877 0 1.01 2.36 2.09 6.54 2.09 4.112 0 7.348-1.214 7.348-2.36.067-.202-.203-.405-.675-.674",
  Orange: "M0 0h24v24H0V0Zm3.43 20.572h17.143v-3.429H3.43v3.429Z",
  Vodafone:
    "M12 0A12 12 0 0 0 0 12A12 12 0 0 0 12 24A12 12 0 0 0 24 12A12 12 0 0 0 12 0M16.25 1.12C16.57 1.12 16.9 1.15 17.11 1.22C14.94 1.67 13.21 3.69 13.22 6C13.22 6.05 13.22 6.11 13.23 6.17C16.87 7.06 18.5 9.25 18.5 12.28C18.54 15.31 16.14 18.64 12.09 18.65C8.82 18.66 5.41 15.86 5.39 11.37C5.38 8.4 7 5.54 9.04 3.85C11.04 2.19 13.77 1.13 16.25 1.12Z",
  "T-Mobile":
    "M6.722 15.84h-4.8v-4.8h4.791v4.8zM1.922 0v8.16H3.36v-.236c0-3.844 2.159-6.24 6.239-6.24h.237v17.279c0 2.396-.957 3.36-3.36 3.36h-.72V24h12.478v-1.676h-.72c-2.395 0-3.36-.957-3.36-3.361V1.676h.237c4.08 0 6.239 2.396 6.239 6.24v.236h1.439V0Zm15.356 15.84h4.8v-4.8h-4.791v4.8z",
};
export function scene(title: string) {
  const groups = [
    /screen|glass|oled|display|samsung|monitor/i,
    /board|water|diagnostic|solder|power|port|IC replacement/i,
    /battery|charging|cable/i,
    /laptop|macbook|ram |ssd|windows|printer/i,
    /network (fix|unlock)|sim|signal/i,
    /account|apple id|security/i,
    /camera|lens|cctv/i,
    /speaker|headphone|airpods|earbuds|microphone|bluetooth|accessor/i,
    /tablet|ipad|stylus/i,
    /console|controller|playstation|xbox/i,
    /wi-fi|router|mesh|smart tv/i,
    /data|backup|migration|android|software|virus/i,
  ];
  return Math.max(
    0,
    groups.findIndex((r) => r.test(title)),
  );
}
export function Art({
  title,
  image,
  cover = false,
}: {
  title: string;
  image?: string;
  cover?: boolean;
}) {
  const i = scene(title),
    carrier = title.split(" · ")[1],
    rows = [0, 130, 247, 363, 480],
    r = Math.floor(i / 3),
    h = rows[r + 1] - rows[r] - 2;
  const scale = Math.max(1, ((cover ? 1.42 : 1) * h) / 158);
  const [failed, setFailed] = useState<string>();
  const dimensions = cover
    ? { width: "100%" as const, height: undefined, aspectRatio: 1.42, borderRadius: 14 }
    : { width: 68, height: 68, borderRadius: 15 };
  if (!image || failed === image) {
    if (carrier && (logos[carrier] || ["MTN", "Telecel"].includes(carrier))) {
      const size = cover ? 84 : 40;
      return (
        <View
          style={{
            ...dimensions,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "white",
          }}
        >
          {logos[carrier] ? (
            <Svg width={size} height={size} viewBox="0 0 24 24">
              <Path
                d={logos[carrier]}
                fill={
                  (
                    {
                      Orange: "#ff7900",
                      Verizon: "#e00000",
                      Airtel: "#e00000",
                      "AT&T": "#009fdb",
                      Vodafone: "#e60000",
                      "T-Mobile": "#e20074",
                    } as Record<string, string>
                  )[carrier]
                }
              />
            </Svg>
          ) : (
            <NativeImage
              resizeMode="contain"
              style={{ width: size, height: size }}
              source={
                carrier === "Telecel"
                  ? require("../assets/payments/telecel.png")
                  : require("../assets/payments/momo.png")
              }
            />
          )}
        </View>
      );
    }
    if (photos[title])
      return (
        <NativeImage
          source={photos[title]}
          style={dimensions}
          resizeMode="contain"
        />
      );
    if (title === "Samsung repairs" || title === "Apple repairs")
      return (
        <View
          style={{
            ...dimensions,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "white",
          }}
        >
          <Logo label={title.split(" ")[0]} />
        </View>
      );
  }
  return image && failed !== image ? (
    <Image
      source={{ uri: image }}
      style={dimensions}
      resizeMode="cover"
      onError={() => setFailed(image)}
    />
  ) : (
    <View
      style={{ ...dimensions, overflow: "hidden", backgroundColor: "#eee" }}
    >
      <NativeImage
        source={require("../assets/service-scenes.png")}
        resizeMode="stretch"
        style={{
          position: "absolute",
          height: ((480 / h) * scale * 100 + "%") as any,
          width: ((((480 / h) * scale) / (cover ? 1.42 : 1)) * 100 +
            "%") as any,
          left: ((0.5 -
            ((((i % 3) * 160 + 80) / h) * scale) / (cover ? 1.42 : 1)) *
            100 +
            "%") as any,
          top: ((0.5 - ((rows[r] + 1 + h / 2) / h) * scale) * 100 + "%") as any,
        }}
      />
      {cover && [0, 1, 2, 6].includes(i) && (
        <LottieView
          autoPlay
          loop
          source={require("../assets/workbench-sparks.json")}
          style={{
            position: "absolute",
            width: "22%",
            height: "36%",
            left: i === 6 ? "20%" : "36%",
            top: i === 6 ? "36%" : "55%",
          }}
        />
      )}
    </View>
  );
}
export function cost(o: any) {
  return o.low
    ? (o.starting ? "From GH₵ " : "GH₵ ") +
        o.low +
        (o.high ? " – " + o.high : "")
    : "Contact for price";
}
