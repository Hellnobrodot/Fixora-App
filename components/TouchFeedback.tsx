import { forwardRef } from "react";
import {
  Platform,
  Pressable as NativePressable,
  ScrollView as NativeScrollView,
  StyleSheet,
  type PressableProps,
  type ScrollViewProps,
  type View,
} from "react-native";

// Foreground keeps the bounded ripple visible over photos and opaque children.
const ripple = { color: "rgba(89, 136, 210, 0.25)", foreground: true, borderless: false };

export const Pressable = forwardRef<View, PressableProps & { quiet?: boolean }>(
  function Pressable({ quiet, style, android_ripple, ...props }, ref) {
    const active = !quiet && !props.disabled && !!props.onPress;
    const fade = active && Platform.OS !== "android";
    return (
      <NativePressable
        {...props}
        ref={ref}
        android_ripple={
          active && Platform.OS === "android" && android_ripple === undefined
            ? ripple
            : android_ripple
        }
        style={fade ? (state) => {
          const resolved = typeof style === "function" ? style(state) : style;
          if (!state.pressed) return resolved;
          const opacity = StyleSheet.flatten(resolved)?.opacity;
          // Keep stronger custom feedback and animated opacity values intact.
          if (opacity != null && (typeof opacity !== "number" || opacity <= 0.68)) {
            return resolved;
          }
          return [resolved, { opacity: 0.68 }];
        } : style}
      />
    );
  },
);

// Preserve useRef<ScrollView> and direct access to native scrolling methods.
export type ScrollView = NativeScrollView;
export const ScrollView = forwardRef<NativeScrollView, ScrollViewProps>(
  function ScrollView({ keyboardShouldPersistTaps = "handled", ...props }, ref) {
    return (
      <NativeScrollView
        {...props}
        ref={ref}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      />
    );
  },
);
