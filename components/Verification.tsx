import { useState, useEffect } from "react";
import {
  Text,
  View,
  Platform,
  AppState,
  ActivityIndicator,
  Modal,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Alert,
  ScrollView,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { Buffer } from "buffer";
function Button({
  title,
  disabled,
  onPress,
}: {
  title: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: title === "Sign out" ? "#eff4ff" : "#2779ef",
        paddingVertical: 14,
        alignItems: "center",
        borderRadius: 27,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          fontFamily: "JakartaBold",
          fontSize: 15,
          color: title === "Sign out" ? "#2779ef" : "white",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function DeviceCheck() {
  const { session, signOut } = useAuth();
  const factor = session?.user.factors?.find(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  const [verified, set] = useState("");
  const token = session?.access_token;
  const [checkingSession, cover] = useState(true);
  const [revoked, block] = useState(false);
  useEffect(() => {
    if (!token) {
      cover(true);
      block(false);
      return;
    }
    let alive = true,
      checking = false;
    let removed = false;
    let verifiedSession = false;
    const timerOffline = setTimeout(() => {
      if (alive && !removed) cover(false);
    }, 4000);
    async function check() {
      if (checking || AppState.currentState === "background") return;
      checking = true;
      try {
        const { data, error } = await supabase.rpc("brelap_active");
        if (alive && !error && data===true) verifiedSession=true;
        if (
          alive &&
          !error &&
          data === false &&
          (await supabase.auth.getSession()).data.session?.access_token ===
            token &&
          alive
        ) {
          removed = true;
          block(true);
          await supabase.auth.signOut({ scope: "local" });
        }
      } finally {
        checking = false;
        if (alive) cover(false);
      }
    }
    void check();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        // Keep the privacy cover in the app switcher. An already verified
        // session can resume its mounted screen while revalidation runs.
        if (verifiedSession && !removed) cover(false);
        void check();
      }
      else if (s === "background") cover(true);
    });
    const timer = setInterval(check, 60000);
    const info = Platform.constants as any;
    void supabase
      .rpc("fixora_device", {
        model_name: [
          info.Brand,
          info.Model || info.systemName || Platform.OS,
          Platform.Version,
        ]
          .filter(Boolean)
          .join(" "),
      })
      .then(() => {});
    return () => {
      alive = false;
      sub.remove();
      clearInterval(timer);
      clearTimeout(timerOffline);
    };
  }, [token]);
  if (token && (revoked || checkingSession))
    return (
      <Modal visible animationType="none" onRequestClose={() => {}}>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
          }}
        >
          {revoked ? (
            <>
              <Text>Session ended. Sign in again to continue.</Text>
              <Button
                title="Sign out"
                onPress={() => void supabase.auth.signOut({ scope: "local" })}
              />
            </>
          ) : (
            <ActivityIndicator />
          )}
        </View>
      </Modal>
    );
  if (!token || !factor || verified === token) return null;
  try {
    if (
      JSON.parse(Buffer.from(token.split(".")[1], "base64").toString()).aal ===
      "aal2"
    )
      return null;
  } catch {}
  return (
    <Modal visible onRequestClose={() => void signOut()}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: "center", padding: 28 }}
        behavior="padding"
      >
        <Authenticator challenge={factor.id} done={() => set(token)} />
        <Button title="Sign out" onPress={() => void signOut()} />
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Authenticator({
  challenge,
  done,
}: {
  challenge?: string;
  done?: () => void;
}) {
  const [id, save] = useState(challenge || ""),
    [secret, show] = useState(""),
    [uri, qr] = useState(""),
    [code, type] = useState(""),
    [busy, wait] = useState(false),
    [active, enable] = useState(false),
    [error, fail] = useState("");
  const m = supabase.auth.mfa;
  useEffect(() => {
    if (!challenge)
      void m.listFactors().then(({ data, error }) => {
        if (error) return fail(error.message);
        const f = data.totp[0];
        if (f) {
          save(f.id);
          enable(true);
        }
      });
  }, []);
  async function submit() {
    wait(true);
    fail("");
    try {
      if (!id) {
        const result = await m.enroll({
          factorType: "totp",
          issuer: "Brelap",
          friendlyName: "Brelap " + Date.now(),
        });
        if (result.error) throw result.error;
        save(result.data.id);
        show(result.data.totp.secret);
        qr(result.data.totp.uri);
        return;
      }
      const res = await m.challengeAndVerify({
        factorId: id,
        code: code.trim(),
      });
      if (res.error) throw res.error;
      if (challenge) {
        done?.();
        return;
      }
      if (active) {
        const result = await m.unenroll({ factorId: id });
        if (result.error) throw result.error;
        save("");
      }
      enable(!active);
      show("");
      qr("");
      type("");
      await supabase.auth.refreshSession();
    } catch (e: any) {
      fail(e.message || "Verification failed");
    } finally {
      wait(false);
    }
  }
  return (
    <View style={{ gap: 14, paddingVertical: 18 }}>
      <Text style={{ fontSize: 20, fontFamily: "JakartaBold" }}>
        {challenge
          ? "Verify your sign-in"
          : active
            ? "Authenticator enabled"
            : "Authenticator app"}
      </Text>
      <Text style={{ fontFamily: "Jakarta" }}>
        {challenge
          ? "Enter your six-digit Brelap code."
          : active
            ? "Enter the current code to disable verification."
            : id
              ? "Scan this code or enter the setup key in your authenticator. Keep a secure backup before continuing."
              : "Use a six-digit code from an authenticator for new Brelap app sign-ins."}
      </Text>
      {!!secret && (
        <View style={{ alignItems: "center", gap: 10 }}>
          <QRCode value={uri} size={148} />
          <Text selectable>{secret}</Text>
        </View>
      )}
      {!!id && (
        <TextInput
          keyboardType="number-pad"
          maxLength={6}
          style={{
            borderRadius: 14,
            backgroundColor: "#eff4fa",
            fontFamily: "JakartaSemi",
            fontSize: 20,
            padding: 16,
          }}
          value={code}
          onChangeText={type}
          placeholder="Six-digit code"
        />
      )}
      {!!error && <Text style={{ color: "#af1533" }}>{error}</Text>}
      <Button
        disabled={busy || (!!id && code.length !== 6)}
        title={
          busy
            ? "Please wait…"
            : challenge
              ? "Verify"
              : active
                ? "Disable verification"
                : id
                  ? "Verify and enable"
                  : "Set up authenticator"
        }
        onPress={submit}
      />
    </View>
  );
}
