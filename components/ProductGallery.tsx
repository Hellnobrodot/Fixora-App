import { useRef, useState, useEffect } from "react";
import { View, Text, ScrollView } from "react-native";
import { Image } from "./DeviceImage";
import { Pressable } from "./TouchFeedback";

export function ProductGallery({
  photos,
  open,
  cover,
}: {
  photos: string[];
  open?: (index: number) => void;
  cover?: (index: number) => void;
}) {
  const [index, set] = useState(0),
    [width, measure] = useState(0);
  const pages = useRef<ScrollView>(null),
    rail = useRef<ScrollView>(null);
  const active = useRef(0);
  function select(i: number, move = true) {
    if (i < 0 || i >= photos.length) return;
    active.current = i;
    set(i);
    if (move) pages.current?.scrollTo({ x: i * width, animated: true });
    rail.current?.scrollTo({
      x: Math.max(0, 66 * i - width / 2 + 45),
      animated: true,
    });
  }
  useEffect(() => {
    pages.current?.scrollTo({ x: active.current * width, animated: false });
  }, [width]);
  return (
    <View onLayout={(e) => measure(e.nativeEvent.layout.width)}>
      <View
        style={{
          height: Math.min(width * 1.07, 450),
          backgroundColor: "#f6f7f9",
        }}
      >
        {!!width && (
          <ScrollView
            ref={pages}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / width);
              if (active.current !== i) select(i, false);
            }}
          >
            {photos.map((uri, i) => (
              <Pressable
                key={i}
                style={{ width, height: "100%" }}
                onPress={() => open?.(i)}
                disabled={!open}
              >
                <Image
                  source={{ uri }}
                  resizeMode="contain"
                  style={{ width, height: "100%" }}
                />
              </Pressable>
            ))}
          </ScrollView>
        )}
        <Text
          style={{
            position: "absolute",
            bottom: 12,
            right: 14,
            color: "white",
            backgroundColor: "#111b",
            borderRadius: 16,
            overflow: "hidden",
            paddingHorizontal: 11,
            paddingVertical: 5,
            fontSize: 12,
          }}
        >
          {index + 1} / {photos.length}
        </Text>
      </View>
      <ScrollView
        ref={rail}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ padding: 12, gap: 8 }}
      >
        {photos.map((uri, i) => (
          <Pressable
            accessibilityLabel={"Photo " + (i + 1)}
            accessibilityState={{ selected: i === index }}
            key={i}
            onPress={() => select(i)}
            style={{
              borderRadius: 12,
              borderWidth: 2,
              padding: 2,
              borderColor: i === index ? "#111" : "#eee",
            }}
          >
            <Image
              source={{ uri }}
              style={{ height: 56, width: 50, borderRadius: 8 }}
            />
          </Pressable>
        ))}
      </ScrollView>
      {cover && (
        <Pressable
          disabled={!index}
          onPress={() => {
            cover(index);
            select(0);
          }}
          style={{ padding: 12, backgroundColor: "#f2f3f5", borderRadius: 14 }}
        >
          <Text style={{ textAlign: "center", fontFamily: "JakartaBold" }}>
            {index ? "Make this the main photo" : "Main photo"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
