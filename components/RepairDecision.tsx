import { useState, useEffect } from "react";
import { View, Text, TextInput, Image, Modal, StyleSheet } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutUp,
  LinearTransition,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Picker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { supabase } from "../supabase";
import { Dialog } from "./Dialogs";
import { Pressable } from "./TouchFeedback";
import { Logo } from "./DeviceField";
import { ui, Btn } from "./OrderKit";
import { repairStatus } from "../constants/repairStatus";

const bucket = supabase.storage.from("repair-evidence");
const pending = (r: any) => ["requested", "matching"].includes(r.status);
export function Gadget({ row: r }: { row: any }) {
  const label = r.device_brand || r.device_category || "Phone";
  const fallback = /tablet|ipad/i.test(label)
    ? "Tablets"
    : /computer|laptop/i.test(label)
      ? "Computers"
      : "Phones";
  return (
    <View style={s.thumb}>
      <Logo
        label={label}
        model={
          r.device_model
            ?.replace(/^Apple /i, "")
            .replace(/^Samsung /i, "")
            .replace(/^Not specified$/, "") || fallback
        }
      />
    </View>
  );
}
export function RepairDecision({
  row: r,
  provider,
  changed,
  detail = false,
}: {
  row: any;
  provider: boolean;
  changed: (r: any) => void;
  detail?: boolean;
}) {
  const router = useRouter();
  const [open, toggle] = useState(false),
    [busy, wait] = useState(false),
    [reason, write] = useState(""),
    [photos, setPhotos] = useState<Picker.ImagePickerAsset[]>([]);
  const choices = provider
    ? [
        "Fully booked",
        "Parts unavailable",
        "Outside my expertise",
        "Outside my service area",
      ]
    : [
        "Device working again",
        "Found another repairer",
        "Price too high",
        "Plans changed",
      ];
  if (
    provider
      ? !pending(r) &&
        !["accepted", "diagnosing"].includes(r.status) &&
        !r.counter_amount
      : ![
          "requested",
          "matching",
          "accepted",
          "diagnosing",
          "quoted",
          "approved",
        ].includes(r.status)
  )
    return null;
  async function attach() {
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.68,
      });
      if (!result.canceled)
        setPhotos((old) => [...old, result.assets[0]].slice(0, 2));
    } catch {
      Dialog.alert("Photo unavailable", "Check your photo permissions.");
    }
  }
  async function submit(decision: string) {
    if (busy) return;
    wait(true);
    const paths: string[] = [];
    try {
      if (decision === "rejected")
        for (const photo of photos) {
          const type = photo.mimeType || "image/jpeg";
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(type) ||
            (photo.fileSize || 0) > 5242880
          )
            throw Error("Choose a JPG, PNG or WebP up to 5 MB.");
          const bytes = await (await fetch(photo.uri)).arrayBuffer();
          const path = r.id + "/" + randomUUID() + "." + type.split("/")[1];
          const upload = await bucket.upload(path, bytes, {
            contentType: type,
          });
          if (upload.error)
            throw Error("Photo upload failed. Retry or remove the photo.");
          paths.push(path);
        }
      const { data, error } = await supabase.rpc("decide_repair", {
        job: r.id,
        decision,
        expected: r.status,
        explanation: decision === "accepted" ? null : reason.trim(),
        photos: paths,
      });
      if (error) throw error;
      changed(data);
      toggle(false);
      if (decision === "accepted" && !detail)
        router.push(("/repair-orders?id=" + r.id) as never);
    } catch (e: any) {
      if (paths.length) void bucket.remove(paths);
      Dialog.alert("Could not update request", e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Animated.View layout={LinearTransition.duration(190)} style={{ gap: 10 }}>
      <View style={ui.row}>
        {provider && pending(r) && !open && (
          <Pressable
            disabled={busy}
            style={[s.button, { backgroundColor: "#225fec" }]}
            onPress={() => submit("accepted")}
          >
            <Text style={[s.label, { color: "white" }]}>Accept</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityState={{ expanded: open }}
          disabled={busy}
          style={s.button}
          onPress={() => toggle(!open)}
        >
          <Text style={s.label}>
            {provider
              ? "Decline"
              : r.status === "quoted"
                ? "Decline quote"
                : "Cancel request"}
          </Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} />
        </Pressable>
      </View>
      {open && (
        <Animated.View
          entering={FadeInDown.duration(220)}
          exiting={FadeOutUp.duration(150)}
          style={{ gap: 10 }}
        >
          <Text style={ui.title}>
            {provider ? "Why are you declining?" : "Why are you cancelling?"}
          </Text>
          <View style={ui.wrap}>
            {choices.map((c) => (
              <Pressable
                key={c}
                disabled={busy}
                onPress={() => write(c)}
                style={[s.chip, reason === c && { backgroundColor: "#d7e7ff" }]}
              >
                <Text style={s.label}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            editable={!busy}
            multiline
            maxLength={500}
            value={reason}
            onChangeText={write}
            style={[ui.field, { minHeight: 72 }]}
            placeholder="Choose a reason or write your own"
          />
          {provider && (
            <View style={ui.wrap}>
              {photos.map((photo, i) => (
                <Pressable
                  disabled={busy}
                  accessibilityLabel="Remove photo"
                  key={i}
                  onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                >
                  <Image source={{ uri: photo.uri }} style={s.thumb} />
                  <Ionicons
                    style={{ position: "absolute", right: 0 }}
                    name="close-circle"
                    size={22}
                  />
                </Pressable>
              ))}
              {photos.length < 2 && (
                <Pressable disabled={busy} onPress={attach} style={s.chip}>
                  <Text style={ui.accent}>＋ Photo (optional)</Text>
                </Pressable>
              )}
            </View>
          )}
          <Btn
            disabled={busy || reason.replace(/\s/g, "").length < 3}
            label={
              busy
                ? "Sending…"
                : provider
                  ? "Send decline"
                  : "Confirm cancellation"
            }
            onPress={() => submit(provider ? "rejected" : "cancelled")}
          />
        </Animated.View>
      )}
    </Animated.View>
  );
}
export function Evidence({ paths }: { paths: string[] }) {
  const [urls, set] = useState<string[]>([]),
    [active, show] = useState(""),
    [retry, refresh] = useState(0),
    [failed, fail] = useState(false);
  const key = paths.join("|");
  useEffect(() => {
    let live = true;
    set([]);
    fail(false);
    bucket.createSignedUrls(paths, 600).then(({ data, error }) => {
      if (live) {
        const images = data?.map((x) => x.signedUrl).filter(Boolean) || [];
        set(images);
        fail(!!error || images.length !== paths.length);
      }
    });
    return () => {
      live = false;
    };
  }, [key, retry]);
  return (
    <View style={ui.row}>
      {urls.map((url) => (
        <Pressable key={url} onPress={() => show(url)}>
          <Image
            style={s.thumb}
            source={{ uri: url }}
            onError={() => fail(true)}
          />
        </Pressable>
      ))}
      {failed && (
        <Pressable onPress={() => refresh(retry + 1)}>
          <Text style={ui.accent}>Retry photos</Text>
        </Pressable>
      )}
      <Modal
        visible={!!active}
        onRequestClose={() => show("")}
        animationType="fade"
      >
        <Pressable
          onPress={() => show("")}
          style={{ flex: 1, backgroundColor: "#111" }}
        >
          {!!active && (
            <Image
              source={{ uri: active }}
              style={{ flex: 1 }}
              resizeMode="contain"
            />
          )}
          <Ionicons
            name="close-circle"
            size={34}
            color="white"
            style={{ position: "absolute", right: 22, top: 52 }}
          />
        </Pressable>
      </Modal>
    </View>
  );
}
export function RepairInbox({
  uid,
  peer,
  enabled,
}: {
  uid: string;
  peer: string;
  enabled: boolean;
}) {
  const [rows, set] = useState<any[]>([]),
    [all, expand] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!uid || !peer || peer === uid || !enabled) return;
    let live = true;
    async function load() {
      const { data } = await supabase
        .from("repair_requests")
        .select(
          "*,customer:profiles!customer_id(full_name),provider:profiles!repairer_id(full_name)",
        )
        .or(
          `and(customer_id.eq.${uid},repairer_id.eq.${peer}),and(customer_id.eq.${peer},repairer_id.eq.${uid})`,
        )
        .order("updated_at", { ascending: false })
        .limit(30);
      if (live && data)
        set(data.sort((a, b) => Number(pending(b)) - Number(pending(a))));
    }
    load();
    const timer = setInterval(load, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [uid, peer, enabled]);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 10, marginVertical: 10 }}>
      <Pressable
        onPress={() => expand(!all)}
        style={[
          ui.row,
          { justifyContent: "space-between", paddingVertical: 6 },
        ]}
      >
        <Text style={ui.title}>
          {rows.length === 1 ? "Repair request" : "Repair requests"}
        </Text>
        <Text style={ui.accent}>
          {all
            ? rows.length === 1
              ? "Show ↓"
              : "Collapse ↑"
            : rows.length > 1
              ? "Show " + rows.length + " ↓"
              : "Hide ↑"}
        </Text>
      </Pressable>
      {(rows.length === 1 && all ? [] : rows.slice(0, all ? 30 : 1)).map(
        (r) => {
          const provider = r.repairer_id === uid;
          return (
            <View
              key={r.id}
              style={[
                ui.card,
                { backgroundColor: "#f5f8ff", borderColor: "#dce7fa" },
              ]}
            >
              <Pressable
                onPress={() =>
                  router.push(("/repair-orders?id=" + r.id) as never)
                }
                style={ui.row}
              >
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={ui.accent}>
                    {provider
                      ? r.customer?.full_name || "Customer"
                      : r.provider?.full_name || "Provider"}{" "}
                    ·{" "}
                    {r.counter_amount
                      ? "Offer pending"
                      : repairStatus[r.status]}
                  </Text>
                  <Text style={ui.title}>
                    {[r.device_brand, r.device_model]
                      .filter((x) => x && x !== "Not specified")
                      .join(" ") || r.device_category}
                  </Text>
                  <Text style={s.label}>{r.issue}</Text>
                  {!!r.issue_details && (
                    <Text numberOfLines={2} style={ui.meta}>
                      {r.issue_details}
                    </Text>
                  )}
                  {!!r.reason && <Text style={ui.meta}>{r.reason}</Text>}
                  <Text style={ui.accent}>View request ›</Text>
                </View>
                <Gadget row={r} />
              </Pressable>
              {!!r.proof_paths?.length && <Evidence paths={r.proof_paths} />}
              {pending(r) && (
                <RepairDecision
                  row={r}
                  provider={provider}
                  changed={(next) =>
                    set((old) =>
                      old.map((x) =>
                        x.id === next.id ? { ...x, ...next } : x,
                      ),
                    )
                  }
                />
              )}
            </View>
          );
        },
      )}
    </View>
  );
}
const s = StyleSheet.create({
  thumb: {
    width: 64,
    height: 74,
    borderRadius: 14,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    flex: 1,
    minHeight: 46,
    borderRadius: 15,
    backgroundColor: "#e9eef7",
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
  },
  label: { fontFamily: "JakartaSemi", fontSize: 14, color: "#162846" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: "#edf1f8",
  },
});
