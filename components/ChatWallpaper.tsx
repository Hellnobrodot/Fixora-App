import {usePreferences} from "../data/localPreferences";
import {memo} from "react";
import {View, Image, StyleSheet} from "react-native";

export const ChatWallpaper = memo(function ChatWallpaper() {
  const prefs=usePreferences();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:prefs.wallpaper}]}>
      {prefs.pattern && <Image
        accessible={false}
        source={require("../assets/chat-pattern@2x.png")}
        resizeMode="repeat"
        fadeDuration={0}
        style={[StyleSheet.absoluteFill,{width:"100%",height:"100%"}]}
      />}
    </View>
  );
});
