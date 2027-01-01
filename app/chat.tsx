import RouteErrorFallback from "../components/RouteErrorFallback";
import { useAuth } from "../data/AuthContext";
import { inbox } from "../data/chat";
import { Pressable } from "../components/TouchFeedback";
import { useState, useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text, View } from "react-native";
import { MessagesPage } from "../components/MainPager";
import { getOrCreateConversation } from "../data/fixoraRepository";
import { ChatWallpaper } from "../components/ChatWallpaper";
export default function Chat() {
  const { messageTo, thread } = useLocalSearchParams<{ messageTo: string; thread?:string }>();
  const threadId = typeof thread==="string" && /^[a-f0-9-]{36}$/i.test(thread) ? thread : "";
  const uid = useAuth().session?.user.id || "";
  const peer =
    typeof messageTo === "string" ? messageTo.trim().toLowerCase() : "";
  return <DirectChat key={uid + ":" + peer + threadId} thread={threadId} uid={uid} messageTo={peer} />;
}

function DirectChat({ uid, messageTo,thread }: {thread:string; uid: string; messageTo: string }) {
  const router = useRouter();
  const unavailable = !thread && (!messageTo || uid === messageTo);
  const cached = thread ||
    inbox.get(uid)?.find((m) => m.other_user?.id === messageTo)?.id || "";
  const [id, set] = useState(cached),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fail(false);
    set(cached);
    if (unavailable || !uid || cached) return;
    getOrCreateConversation(messageTo)
      .then((v) => {
        if (active) v ? set(v) : fail(true);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [messageTo, attempt, uid, unavailable, cached]);
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "white" }}
    >
      <View style={{ flex: 1 }}>
        {!unavailable && id ? (
          <MessagesPage
            direct
            initialSelected={id}
            onClose={() => router.canGoBack()?router.back():router.replace("/")}
            onOpenProfile={(uid) => router.push(("/profile/" + uid) as never)}
            onUnreadCountChange={() => {}}
          />
        ) : (
          <>
            <ChatWallpaper />
            <Pressable onPress={() => router.back()}>
              <Text style={{ fontSize: 18, padding: 24 }}>Back</Text>
            </Pressable>
            {unavailable && (
              <Text style={{ textAlign: "center", padding: 20 }}>
                {messageTo
                  ? "You can’t message yourself. Choose another account."
                  : "No recipient selected."}
              </Text>
            )}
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

export function ErrorBoundary({ retry }: { retry: () => void }) {
  return <RouteErrorFallback title="Chat" retry={retry} />;
}
