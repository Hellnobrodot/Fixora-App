import { useSyncExternalStore } from "react";
import {
  Modal,
  Text,
  View,
  Pressable,
  ScrollView,
  useWindowDimensions,
  type AlertButton,
  type AlertOptions,
} from "react-native";
import A, { FadeInDown } from "react-native-reanimated";
type Prompt = {
  title: string;
  message?: string;
  buttons?: AlertButton[];
  options?: AlertOptions;
};
const queue: Prompt[] = [];
const subs = new Set<() => void>();
function refresh() {
  subs.forEach((f) => f());
}
function subscribe(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
export const Dialog = {
  alert(
    title: string,
    message?: string,
    buttons?: AlertButton[],
    options?: AlertOptions,
  ) {
    queue.push({ title, message, buttons, options });
    refresh();
  },
};
export function DialogHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => queue[0],
    () => undefined,
  );
  const { height } = useWindowDimensions();
  if (!current) return null;
  const buttons: AlertButton[] = current.buttons?.length
    ? current.buttons
    : [{ text: "OK" }];
  function close(button?: AlertButton) {
    if (current !== queue[0] || (!button && !current?.options?.cancelable))
      return;
    queue.shift();
    refresh();
    if (button) button.onPress?.();
    else current.options?.onDismiss?.();
  }
  return (
    <Modal
      transparent
      visible
      statusBarTranslucent
      onRequestClose={() =>
        close(
          buttons.find((b) => b.style === "cancel") ||
            (buttons.length === 1 &&
            buttons[0].style !== "destructive" &&
            !buttons[0].onPress
              ? buttons[0]
              : undefined),
        )
      }
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 26,
          backgroundColor: "#09122466",
        }}
      >
        <Pressable
          style={{ position: "absolute", inset: 0 }}
          onPress={() => close()}
        />
        <A.View
          entering={FadeInDown.duration(145)}
          style={{
            backgroundColor: "white",
            width: "100%",
            maxWidth: 355,
            maxHeight: height * 0.75,
            borderRadius: 24,
            overflow: "hidden",
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{ paddingTop: 24 }}
          >
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: "JakartaBold",
                fontSize: 18,
                textAlign: "center",
                paddingHorizontal: 20,
                color: "#121925",
              }}
            >
              {current.title}
            </Text>
            {!!current.message && (
              <Text
                selectable
                style={{
                  marginTop: 9,
                  paddingHorizontal: 22,
                  fontSize: 15,
                  lineHeight: 22,
                  color: "#51596b",
                  textAlign: "center",
                }}
              >
                {current.message}
              </Text>
            )}
            <View style={{ marginTop: 21 }}>
              {buttons.map((b, i) => (
                <Pressable
                  key={i}
                  onPress={() => close(b)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    padding: 16,
                    borderTopWidth: 0.6,
                    borderColor: "#e7e9ee",
                    backgroundColor: pressed ? "#eff5ff" : "white",
                  })}
                >
                  <Text
                    style={{
                      textAlign: "center",
                      fontFamily: "JakartaSemi",
                      fontSize: 15,
                      color:
                        b.style === "destructive"
                          ? "#c82346"
                          : b.style === "cancel"
                            ? "#434959"
                            : "#1963d3",
                    }}
                  >
                    {b.text || "OK"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </A.View>
      </View>
    </Modal>
  );
}
