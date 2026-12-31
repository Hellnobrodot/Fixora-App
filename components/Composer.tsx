import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useRef } from "react";
import {
  Dimensions,
  type KeyboardEvent,
  Animated,
  Keyboard,
  Modal,
  Platform,
  View,
  type ViewProps,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Sheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";

// Measure the actual overlap so adjustResize and edge-to-edge windows both work.
export function KeyboardDock({ children, ...props }: ViewProps) {
  const ref = useRef<View>(null),
    pad = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let frame = 0;
    const update = (event?: KeyboardEvent, hide = false) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        ref.current?.measureInWindow((_, y, w, h) => {
          const coords = event?.endCoordinates ?? Keyboard.metrics();
          const top =
            hide || !coords
              ? undefined
              : Platform.OS === "android"
                ? coords.screenY ||
                  Dimensions.get("window").height - coords.height
                : coords.screenY;
          Animated.timing(pad, {
            toValue: top ? Math.max(0, y + h - top) : 0,
            duration: event?.duration || 180,
            useNativeDriver: false,
          }).start();
        }),
      );
    };
    const events =
      Platform.OS === "ios"
        ? ([
            "keyboardWillChangeFrame",
            "keyboardDidShow",
            "keyboardDidHide",
          ] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const listeners = events.map((e) =>
      Keyboard.addListener(e, (event) =>
        update(event, e === "keyboardDidHide"),
      ),
    );
    const resize = Dimensions.addEventListener("change", () => update());
    update();
    return () => {
      resize.remove();
      listeners.forEach((l) => l.remove());
      cancelAnimationFrame(frame);
    };
  }, [pad]);
  return (
    <View ref={ref} collapsable={false} {...props}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={{ height: pad, flexShrink: 0 }}
      />
    </View>
  );
}
export function Composer({
  close,
  children,
  motion = false,
  locked = false,
  compact = false,
  comments = false,
  fit = false,
  handleOnly = false,
}: {
  close: () => void;
  children: React.ReactNode;
  motion?: boolean;
  locked?: boolean;
  compact?: boolean;
  comments?: boolean;
  fit?: boolean;
  handleOnly?: boolean;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible onRequestClose={close} animationType="none">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardDock style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            <Sheet
              snapPoints={
                fit ? undefined : compact ? ["42%", "78%"] : ["78%", "97%"]
              }
              animateOnMount={motion}
              index={0}
              enableDynamicSizing={fit}
              maxDynamicContentSize={height - insets.top - 40}
              enableContentPanningGesture={!handleOnly}
              enablePanDownToClose={!locked}
              onClose={close}
              enableBlurKeyboardOnGesture
              android_keyboardInputMode="adjustResize"
              backdropComponent={(p) => (
                <BottomSheetBackdrop
                  {...p}
                  pressBehavior={locked ? "none" : "close"}
                  appearsOnIndex={0}
                  disappearsOnIndex={-1}
                />
              )}
            >
              {comments ? (
                children
              ) : (
                <BottomSheetScrollView
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{
                    paddingHorizontal: 18,
                    paddingBottom: Math.max(16, insets.bottom + 8),
                  }}
                >
                  {children}
                </BottomSheetScrollView>
              )}
            </Sheet>
          </View>
        </KeyboardDock>
      </GestureHandlerRootView>
    </Modal>
  );
}
