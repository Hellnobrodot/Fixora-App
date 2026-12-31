import { forwardRef } from "react";
import {
  Pressable as NativePressable,
  ScrollView as NativeScrollView,
  StyleSheet,
  Vibration,
  Platform,
  type PressableProps,
  type ScrollViewProps,
  type View,
} from "react-native";

export const Pressable = forwardRef<View, PressableProps & { quiet?: boolean }>(
  function Pressable({ quiet, style, android_ripple, ...props }, ref) {
    const active = !quiet && !props.disabled && !!props.onPress;
    const fade = active && !android_ripple;
    return (
      <NativePressable
        {...props}
        ref={ref}
        android_ripple={android_ripple}
        unstable_pressDelay={props.unstable_pressDelay ?? 0}
        onLongPress={
          props.onLongPress &&
          ((event) => {
            if (Platform.OS === "android") Vibration.vibrate(14);
            props.onLongPress?.(event);
          })
        }
        style={
          fade
            ? (state) => {
                const resolved =
                  typeof style === "function" ? style(state) : style;
                if (!state.pressed) return resolved;
                const opacity = StyleSheet.flatten(resolved)?.opacity;
                // Keep stronger custom feedback and animated opacity values intact.
                if (
                  opacity != null &&
                  (typeof opacity !== "number" || opacity <= 0.84)
                ) {
                  return resolved;
                }
                return [
                  resolved,
                  {
                    opacity: 0.84,
                    ...(StyleSheet.flatten(resolved)?.transform
                      ? {}
                      : { transform: [{ scale: 0.987 }] }),
                  },
                ];
              }
            : style
        }
      />
    );
  },
);

// Preserve useRef<ScrollView> and direct access to native scrolling methods.
export type ScrollView = NativeScrollView;
export const ScrollView = forwardRef<NativeScrollView, ScrollViewProps>(
  function ScrollView(
    { keyboardShouldPersistTaps = "handled", ...props },
    ref,
  ) {
    return (
      <NativeScrollView
        {...props}
        ref={ref}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      />
    );
  },
);
