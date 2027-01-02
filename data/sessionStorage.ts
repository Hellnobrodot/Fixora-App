import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { getRandomBytes } from "expo-crypto";
import { Buffer } from "buffer";
import { secretbox } from "tweetnacl";

export function protectedKey(name: string, legacy?: Uint8Array) {
  const stored = SecureStore.getItem(name);
  if (stored) return Buffer.from(stored, "base64");
  const key = legacy ?? getRandomBytes(secretbox.keyLength);
  SecureStore.setItem(name, Buffer.from(key).toString("base64"), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}

// Every authenticated request may consult session storage. Leave hardware
// key access off the UI thread, still requiring an unlocked keychain.
async function sessionKey(name:string){
  const slot="auth."+name;
  const saved=await SecureStore.getItemAsync(slot);
  if(saved)return Buffer.from(saved,"base64");
  const key=getRandomBytes(secretbox.keyLength);
  await SecureStore.setItemAsync(slot,Buffer.from(key).toString("base64"),{
    keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}

// Serialize migration with sign-out and refresh. Large tokens stay outside Keychain.
let tail = Promise.resolve();
function queue<T>(work: () => Promise<T>) {
  const result = tail.then(work);
  tail = result.then(() => {}, () => {});
  return result;
}
const prefix = "sealed.1.";
async function save(name: string, value: string) {
  const nonce = getRandomBytes(secretbox.nonceLength);
  const box = secretbox(Buffer.from(value), nonce, await sessionKey(name));
  return AsyncStorage.setItem(name, prefix + Buffer.concat([nonce, box]).toString("base64"));
}
export const sessionStorage = Platform.OS === "web" ? AsyncStorage : {
  setItem: (name: string, value: string) => queue(() => save(name, value)),
  removeItem: (name: string) => queue(() => AsyncStorage.removeItem(name)),
  getItem: (name: string) => queue(async () => {
    const value = await AsyncStorage.getItem(name);
    if (!value) return null;
    if (!value.startsWith(prefix)) {
      await save(name, value);
      return value;
    }
    const bytes = Buffer.from(value.slice(prefix.length), "base64");
    if (bytes.length < 40) return null;
    const plain = secretbox.open(bytes.subarray(24), bytes.subarray(0,24), await sessionKey(name));
    return plain ? Buffer.from(plain).toString() : null;
  }),
};
