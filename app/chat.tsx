import RouteErrorFallback from "../components/RouteErrorFallback";
import {useAuth} from "../data/AuthContext";
import {inbox} from "../data/chat";
import {Pressable} from "../components/TouchFeedback";
import { useState, useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text, View } from "react-native";
import { MessagesPage } from "../components/MainPager";
import { getOrCreateConversation } from "../data/fixoraRepository";
import { ChatWallpaper } from "../components/ChatWallpaper";
export default function Chat() {
  const router = useRouter(),
    { messageTo } = useLocalSearchParams<{ messageTo: string }>();
  const uid=useAuth().session?.user.id||"";
  const cached=inbox.get(uid)?.find(m=>m.other_user?.id===messageTo)?.id||"";
  const [id, set] = useState(cached),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fail(false);
    set(cached);
    if(uid&&uid===messageTo){router.replace("/community");return;}if(!uid||cached)return;
    getOrCreateConversation(messageTo)
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [messageTo, attempt,uid]);
  return (
    <SafeAreaView edges={["top","left","right"]} style={{ flex: 1, backgroundColor: "white" }}>
      <View style={{ flex: 1 }}>
        {id ? (
          <MessagesPage
            direct
            initialSelected={id}
            onClose={() => router.back()}
            onOpenProfile={(uid) => router.push(("/profile/" + uid) as never)}
            onUnreadCountChange={() => {}}
          />
        ) : (
          <>
            <ChatWallpaper />
            <Pressable onPress={() => router.back()}>
              <Text style={{ fontSize: 18, padding: 24 }}>Back</Text>
            </Pressable>
            {error && (
              <Pressable onPress={() => retry((n) => n + 1)}>
                <Text style={{ textAlign: "center" }}>
                  Couldn’t open this conversation. Retry
                </Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

export function ErrorBoundary({retry}:{retry:()=>void}) {
 return <RouteErrorFallback title="Chat" retry={retry}/>;
}
