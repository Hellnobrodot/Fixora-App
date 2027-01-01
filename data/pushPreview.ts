import { NativeModules, Platform } from "react-native";
import { supabase } from "../supabase";
import { messagePreview } from "./alerts";
import { activate, currentAccount } from "./device";
import { preferences } from "./localPreferences";

const task = "fixora_private_preview_v1";
export const compact =
  Platform.OS === "android" && NativeModules.FixoraLiveEffects?.pushStyle === 2;

if (compact) {
  const tasks: typeof import("expo-task-manager") = require("expo-task-manager");
  tasks.defineTask<import("expo-notifications").NotificationTaskPayload>(
    task,
    async ({ data, error }) => {
      if (error || !data || !("data" in data)) return;
      let hint;
      try {
        hint = data.data?.dataString
          ? JSON.parse(data.data.dataString)
          : data.data;
      } catch {
        return;
      }
      if (!hint) return;
      if (!hint.localPreview || !hint.notificationId) return;
      const user = (await supabase.auth.getSession()).data.session?.user.id;
      if (
        !user ||
        user !== hint.recipient ||
        (currentAccount() && currentAccount() !== user)
      )
        return;
      if (!currentAccount()) activate(user);
      let body = "New message";
      if (preferences().preview) {
        try {
          const { data: notice } = await supabase
            .from("notifications")
            .select("entity_id,actor_id,source_message_id,is_read")
            .eq("id", hint.notificationId)
            .eq("recipient_id", user)
            .eq("type", "message")
            .maybeSingle();
          if (notice?.is_read) return;
          if (!notice?.source_message_id) throw Error("No preview source");
          const { data: row } = await supabase
            .from("messages")
            .select("body,sender_id,message_type,deleted_at")
            .eq("conversation_id", notice.entity_id)
            .eq("sender_id", notice.actor_id)
            .eq("id", notice.source_message_id)
            .maybeSingle();
          if (row?.deleted_at) return;
          if (row) {
            const text = await require("./chat").decodeBody(
              notice.entity_id,
              row,
            );
            body =
              text && !text.startsWith("🔒")
                ? messagePreview(text).slice(0, 240)
                : "New message";
          }
        } catch {
          /* Keep the private fallback on transient failures. */
        }
      }
      if (currentAccount() !== user || !preferences().preview)
        body = "New message";
      if ((await supabase.auth.getSession()).data.session?.user.id !== user)
        return;
      const api: typeof import("expo-notifications") = require("expo-notifications");
      await api.scheduleNotificationAsync({
        identifier: hint.notificationId,
        content: {
          autoDismiss: false,
          title: hint.sender,
          body,
          sound: "default",
          categoryIdentifier: "fixoraChat",
          data: {
            notificationId: hint.notificationId,
            avatar: hint.avatar,
            actions: "fixoraChat",
          },
        },
        trigger: { channelId: "activity" },
      });
    },
  );
}
export async function enablePreviews(api: typeof import("expo-notifications")) {
  if (!compact) return false;
  const tasks: typeof import("expo-task-manager") = require("expo-task-manager");
  if (!(await tasks.isTaskRegisteredAsync(task)))
    await api.registerTaskAsync(task);
  return tasks.isTaskRegisteredAsync(task);
}
