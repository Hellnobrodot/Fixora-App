import {PropsWithChildren} from "react";
import {KeyboardAvoidingView,Platform} from "react-native";
import A,{useAnimatedKeyboard,useAnimatedStyle} from "react-native-reanimated";
import {useSafeAreaInsets} from "react-native-safe-area-context";

// Reanimated consumes Android IME animation insets, including the nav bar when
// translucent. Keep a single bottom inset owner in both chat entry points.
function AndroidDock({children}:PropsWithChildren){
 const {bottom}=useSafeAreaInsets();
 const keyboard=useAnimatedKeyboard({isStatusBarTranslucentAndroid:true,isNavigationBarTranslucentAndroid:true});
 const style=useAnimatedStyle(()=>({paddingBottom:Math.max(bottom,keyboard.height.value)}));
 return <A.View style={[{flex:1},style]}>{children}</A.View>;
}
export function ChatDock({children}:PropsWithChildren){
 const {top,bottom}=useSafeAreaInsets();
 return Platform.OS==="android"?<AndroidDock>{children}</AndroidDock>:<KeyboardAvoidingView style={{flex:1,marginBottom:bottom}} behavior="padding" keyboardVerticalOffset={top}>{children}</KeyboardAvoidingView>
}
