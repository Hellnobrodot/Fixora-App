import { Image, StyleSheet, View } from "react-native";

const art = {
  silk: require("../assets/surfaces/silk.webp"),
  ribbon: require("../assets/surfaces/ribbon.webp"),
  orbit: require("../assets/surfaces/orbit.webp"),
  glass: require("../assets/surfaces/glass.webp"),
};

// Clip only the decoration. Shadows, overlapping avatars and touch targets stay intact.
export function CardBackdrop({radius, pattern = "glass", strength = 0.28}: {
  radius: number;
  pattern?: keyof typeof art;
  strength?: number;
}) {
  const edge = pattern === "orbit" || pattern === "glass";
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, {borderRadius: radius, overflow: "hidden"}]}>
      <Image accessible={false} fadeDuration={0} source={art[pattern]} resizeMode="stretch"
        style={{position:"absolute", bottom:0, right:0, width:edge ? "64%" : "100%",
          aspectRatio:1.79, maxHeight:edge ? "100%" : "56%", opacity:strength}} />
    </View>
  );
}
