import { useEffect, useState } from "react";
import Storage from "@react-native-async-storage/async-storage";
import { View, Text, TextInput, Modal, Alert, AppState } from "react-native";
import { Pressable } from "./TouchFeedback";
import { pbkdf2Async } from "@noble/hashes/pbkdf2";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { getRandomBytesAsync } from "expo-crypto";
type RecordLock = { salt: string; hash: string; ids: string[] };
export function useGroupLock(uid: string) {
  const key = "groupLock:" + uid;
  const [record, set] = useState<RecordLock>(),
    [open, show] = useState(false),
    [target, ask] = useState<string>(),
    [busy, wait] = useState(false),
    [input, type] = useState(""),
    [confirm, repeat] = useState("");
  useEffect(() => {
    Storage.getItem(key)
      .then((v) => set(v ? JSON.parse(v) : { salt: "", hash: "", ids: [] }))
      .catch(() => Alert.alert("Could not load group lock"));
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") show(false);
    });
    return () => sub.remove();
  }, [key]);
  function close() {
    ask(undefined);
    type("");
    repeat("");
  }
  async function submit() {
    if (!record || busy || target === undefined) return;
    if (!/^\d{6}$/.test(input)) return Alert.alert("Enter six digits");
    if (!record.hash && !confirm) {
      repeat(input);
      type("");
      return;
    }
    if (confirm && input !== confirm) {
      repeat("");
      type("");
      return Alert.alert("PINs did not match");
    }
    wait(true);
    try {
      const salt = record.salt || bytesToHex(await getRandomBytesAsync(24));
      const hash = bytesToHex(
        await pbkdf2Async(sha256, input, salt, {
          c: 120000,
          dkLen: 32,
          asyncTick: 8,
        }),
      );
      if (record.hash && hash !== record.hash) {
        type("");
        return Alert.alert("Incorrect PIN");
      }
      if (!target) show(true);
      else {
        const ids = record.ids.includes(target)
          ? record.ids.filter((x) => x !== target)
          : record.ids.concat(target);
        const next = {
          salt: ids.length ? salt : "",
          hash: ids.length ? hash : "",
          ids,
        };
        await Storage.setItem(key, JSON.stringify(next));
        set(next);
      }
      close();
    } catch {
      Alert.alert("Could not update chat lock");
    } finally {
      wait(false);
    }
  }
  return {
    ready: !!record,
    ids: record?.ids || [],
    open,
    toggle: (id: string) => ask(id),
    prompt:
      target !== undefined ? (
        <Modal transparent onRequestClose={close} animationType="fade">
          <View
            style={{
              flex: 1,
              paddingTop: "25%",
              paddingHorizontal: 24,
              backgroundColor: "#0007",
            }}
          >
            <View
              style={{
                backgroundColor: "white",
                padding: 22,
                gap: 16,
                borderRadius: 20,
              }}
            >
              <Text style={{ fontSize: 18 }}>
                {confirm
                  ? "Confirm PIN"
                  : record?.hash
                    ? "Enter chat PIN"
                    : "Set a six-digit chat PIN"}
              </Text>
              <TextInput
                autoFocus
                keyboardType="number-pad"
                secureTextEntry
                value={input}
                onChangeText={type}
                maxLength={6}
                style={{
                  fontSize: 22,
                  borderBottomWidth: 2,
                  borderColor: "#156046",
                }}
              />
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                <Pressable onPress={close} disabled={busy}>
                  <Text>Cancel</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={submit}>
                  <Text style={{ color: "#156046" }}>
                    {busy ? "Checking…" : "Continue"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null,
  };
}
