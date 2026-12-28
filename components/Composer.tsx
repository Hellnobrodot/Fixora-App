import { useEffect, useRef } from "react";
import {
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
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        ref.current?.measureInWindow((_, y, w, h) => {
          const top = Keyboard.metrics()?.screenY;
          Animated.timing(pad, {
            toValue: top ? Math.max(0, y + h - top) : 0,
            duration: 220,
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
    const listeners = events.map((e) => Keyboard.addListener(e, update));
    update();
    return () => {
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
  compact = false,
  comments = false,
}: {
  close: () => void;
  children: React.ReactNode;
  compact?: boolean;
  comments?: boolean;
}) {
  return (
    <Modal transparent visible onRequestClose={close} animationType="fade">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardDock style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            <Sheet
              snapPoints={compact ? ["42%", "78%"] : ["78%", "97%"]}
              index={0}
              enableDynamicSizing={false}
              enablePanDownToClose
              onClose={close}
              enableBlurKeyboardOnGesture
              android_keyboardInputMode="adjustResize"
              backdropComponent={(p) => (
                <BottomSheetBackdrop
                  {...p}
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
                    paddingBottom: 30,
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
