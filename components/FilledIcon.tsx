import { Ionicons as NativeIcon } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { paths } from "../constants/phosphorPaths";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof NativeIcon>;
export function FilledIcon({
  name,
  size = 20,
  color = "black",
  style,
  ...rest
}: Props) {
  const key = String(name).replace(/-outline$/, "");
  const d = paths[key];
  if (!d)
    return (
      <NativeIcon
        name={name}
        size={size}
        color={color}
        style={style}
        {...rest}
      />
    );
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      style={style as ComponentProps<typeof Svg>["style"]}
      pointerEvents="none"
    >
      <Path d={d} fill={String(color)} />
    </Svg>
  );
}
FilledIcon.glyphMap = NativeIcon.glyphMap;
