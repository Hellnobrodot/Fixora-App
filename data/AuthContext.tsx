import {supabaseConfig} from "../supabase"
import {activate,currentAccount} from "./device"
import {sessionStorage as AsyncStorage} from "./sessionStorage"
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import {
  isSupabaseConfigured,
  requireSupabaseConfig,
  supabase,
} from "../supabase";
import {
  authMessage,
  cleanCode,
  isValidUsername,
  normalizeUsername,
} from "./authValidation";

export type SignUpInput = {
  fullName: string;
  lastName: string;
  username: string;
  email: string;
  location: string;
  country:string;
  password: string;
};

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  authLinkError: string;
  authLinkType: string;
  clearAuthLinkError: () => void;
  checkUsername: (username: string) => Promise<boolean>;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<{ needsEmailConfirmation: boolean }>;
  verifySignUpCode: (email: string, code: string) => Promise<void>;
  resendSignUpCode: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  verifyPasswordResetCode: (email: string, code: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readLinkParams(url: string) {
  const beforeHash = url.split("#", 1)[0];
  const query = beforeHash.includes("?")
    ? beforeHash.slice(beforeHash.indexOf("?") + 1)
    : "";
  const fragment = url.includes("#") ? url.slice(url.indexOf("#") + 1) : "";
  const params: Record<string, string> = {};
  for (const entry of `${query}&${fragment}`.split("&")) {
    if (!entry) continue;
    const splitAt = entry.indexOf("=");
    const key = splitAt < 0 ? entry : entry.slice(0, splitAt);
    const value = splitAt < 0 ? "" : entry.slice(splitAt + 1);
    try {
      params[decodeURIComponent(key.replace(/\+/g, " "))] = decodeURIComponent(
        value.replace(/\+/g, " "),
      );
    } catch {
      // Ignore malformed URL parameters; Supabase will reject an invalid token.
    }
  }
  return params;
}

function isOtpType(
  value: string,
): value is
  "signup" | "invite" | "magiclink" | "recovery" | "email_change" | "email" {
  return [
    "signup",
    "invite",
    "magiclink",
    "recovery",
    "email_change",
    "email",
  ].includes(value);
}

async function functionErrorMessage(error: unknown) {
  const context = (error as { context?: Response } | null)?.context;
  if (!context || context.status >= 500)
    return "Sign-in is unavailable. Try your email address or try again shortly.";
  if (context.status === 429)
    return "Too many attempts. Wait a moment and try again.";
  if (context && typeof context.clone === "function") {
    try {
      const body = await context.clone().json();
      if (body?.code === "email_not_confirmed") {
        return "Enter the email verification code we sent, then try again.";
      }
    } catch {
      // Use the safe generic message below when no structured response is available.
    }
  }
  return "Username or password is incorrect.";
}

function logUsernameAvailabilityError(error: unknown) {
  const details = error as {
    name?: string;
    message?: string;
    status?: number;
    context?: { status?: number };
  } | null;
  console.warn("[auth] username availability request failed", {
    name: details?.name ?? "unknown",
    message: details?.message ?? "unknown",
    status: details?.context?.status ?? details?.status ?? null,
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authLinkError, setAuthLinkError] = useState("");
  const [authLinkType, setAuthLinkType] = useState("");

  useEffect(() => {
    let alive = true;
    let handlingLink = false;

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const handleAuthLink = async (url: string) => {
      const params = readLinkParams(url);
      const type = params.type || "";
      if (params.error || params.error_description) {
        setAuthLinkError(
          "Sign-in was cancelled or the link expired. Try again on the same device.",
        );
        setLoading(false);
        return;
      }
      if (
        !params.code &&
        !params.token_hash &&
        !(params.access_token && params.refresh_token)
      )
        return;
      if (handlingLink) return;

      handlingLink = true;
      setLoading(true);
      setAuthLinkError("");
      try {
        let error: Error | null = null;
        if (params.code) {
          const result = await supabase.auth.exchangeCodeForSession(
            params.code, params.sb_flow_id ? {flowId:params.sb_flow_id} : undefined,
          );
          error = result.error;
        } else if (params.token_hash && isOtpType(type)) {
          const result = await supabase.auth.verifyOtp({
            token_hash: params.token_hash,
            type,
          });
          error = result.error;
        } else if (params.access_token && params.refresh_token) {
          const result = await supabase.auth.setSession({
            access_token: params.access_token,
            refresh_token: params.refresh_token,
          });
          error = result.error;
        }
        if (error) throw error;
        if (alive) setAuthLinkType(type || "signup");
      } catch {
        if (alive)
          setAuthLinkError(
            "Sign-in was cancelled or the link expired. Try again on the same device.",
          );
      } finally {
        handlingLink = false;
        if (alive) setLoading(false);
      }
    };

    let changed=false
    // Supabase may wait for a token refresh without a network. Reuse the
    // existing persisted identity for local display only, never for writes.
    const localSession=async()=>{
      try{
      const project=new URL(supabaseConfig.url).hostname.split(".")[0]
      const raw=await AsyncStorage.getItem("sb-"+project+"-auth-token")
      const saved=raw?JSON.parse(raw):null
      if(!alive||changed||!saved?.user?.id)return
      activate(saved.user.id);setSession(saved);setLoading(false)
      }catch{}
    }
    void localSession()
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return;
      if(!nextSession&&_event==="INITIAL_SESSION"&&currentAccount())return
      if(nextSession||_event==="SIGNED_OUT"){changed=true;activate(nextSession?.user.id||"")}
      setSession(nextSession);
      setLoading(false);
    });
    const linkSubscription = Linking.addEventListener("url", ({ url }) => {
      void handleAuthLink(url);
    });

    const initialize = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) await handleAuthLink(initialUrl);
        const { data, error } = await supabase.auth.getSession();
        if (!alive) return;
        if (error)
          console.warn("Unable to restore Supabase session:", error.message);
        if(data.session&&!changed){activate(data.session.user.id);setSession(data.session)}
      } catch (error) {
        if (alive) console.warn("Unable to restore Supabase session:", error);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void initialize();

    return () => {
      alive = false;
      subscription.unsubscribe();
      linkSubscription.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      loading,
      authLinkError,
      authLinkType,
      clearAuthLinkError() {
        setAuthLinkError("");
      },
      async checkUsername(username) {
        requireSupabaseConfig();
        const normalized = normalizeUsername(username.trim().replace(/^@/, ""));
        if (!isValidUsername(normalized))
          throw new Error(
            "Use 3–30 letters, numbers, dots, underscores, or hyphens.",
          );
        const { data, error } = await supabase.functions.invoke(
          "username-auth",
          {
            body: { action: "check-username", username: normalized },
          },
        );
        if (error) {
          logUsernameAvailabilityError(error);
          throw new Error(
            "Could not check username availability. Try again in a moment.",
          );
        }
        if (typeof data?.available !== "boolean") {
          console.warn("[auth] username availability response was invalid", {
            hasData: Boolean(data),
          });
          throw new Error(
            "Could not check username availability. Try again in a moment.",
          );
        }
        return data.available;
      },
      async signIn(username, password) {
        requireSupabaseConfig();
        const normalized = normalizeUsername(username.trim().replace(/^@/, ""));
        if (normalized.includes("@") && !normalized.startsWith("@")) {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: normalized,
            password,
          });
          if (error)
            throw new Error(
              authMessage(error, "Email or password is incorrect."),
            );
          if (!data?.session)
            throw new Error("Sign-in could not be completed. Try again.");
          setSession(data.session);
          return;
        }
        if (!isValidUsername(normalized) || !password)
          throw new Error("Enter your username and password.");
        const { data, error } = await supabase.functions.invoke(
          "username-auth",
          {
            body: { action: "sign-in", username: normalized, password },
          },
        );
        if (error) throw new Error(await functionErrorMessage(error));
        if (!data?.access_token || !data?.refresh_token)
          throw new Error("Username or password is incorrect.");
        const { data: established, error: sessionError } =
          await supabase.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          });
        if (sessionError || !established?.session)
          throw new Error("Sign-in could not be completed. Try again.");
        setSession(established.session);
      },
      async signUp(input) {
        requireSupabaseConfig();
        const username = normalizeUsername(input.username);
        if (!isValidUsername(username))
          throw new Error(
            "Use 3–30 letters, numbers, dots, underscores, or hyphens for your username.",
          );
        const { data: usernameCheck, error: usernameCheckError } =
          await supabase.functions.invoke("username-auth", {
            body: { action: "check-username", username },
          });
        if (usernameCheckError) {
          logUsernameAvailabilityError(usernameCheckError);
          throw new Error(
            "Could not check username availability. Try again in a moment.",
          );
        }
        if (typeof usernameCheck?.available !== "boolean") {
          console.warn("[auth] username availability response was invalid", {
            hasData: Boolean(usernameCheck),
          });
          throw new Error(
            "Could not check username availability. Try again in a moment.",
          );
        }
        if (!usernameCheck.available)
          throw new Error("That username is already taken.");
        const { data, error } = await supabase.auth.signUp({
          email: input.email.trim().toLowerCase(),
          password: input.password,
          options: {
            emailRedirectTo: Linking.createURL("auth/callback"),
            data: {
              full_name: input.fullName.trim(),
              last_name: input.lastName.trim(),
              username,
              location: input.location.trim(),
              country: input.country,
            },
          },
        });
        if (error)
          throw new Error(
            authMessage(
              error,
              "We couldn't create your account. Check your details and try again.",
            ),
          );
        if (!data.session && data.user?.identities?.length === 0) {
          throw new Error(
            "If you already have an account, sign in or use Forgot password? to recover it.",
          );
        }
        return { needsEmailConfirmation: !data.session };
      },
      async verifySignUpCode(email, code) {
        requireSupabaseConfig();
        const { data, error } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: cleanCode(code),
          type: "signup",
        });
        if (error)
          throw new Error(
            authMessage(
              error,
              "That verification code is invalid or expired. Request a new code and try again.",
            ),
          );
        if (!data?.session)
          throw new Error(
            "Your session could not be started. Please try again.",
          );
        setSession(data.session);
      },
      async resendSignUpCode(email) {
        requireSupabaseConfig();
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: email.trim().toLowerCase(),
          options: { emailRedirectTo: Linking.createURL("auth/callback") },
        });
        if (error)
          throw new Error(
            authMessage(
              error,
              "We couldn't resend the verification code. Wait a moment and try again.",
            ),
          );
      },
      async requestPasswordReset(email) {
        requireSupabaseConfig();
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
          {
            redirectTo: Linking.createURL("reset-password"),
          },
        );
        if (error)
          throw new Error(
            authMessage(
              error,
              "We couldn't send the reset code. Check the address and try again.",
            ),
          );
      },
      async verifyPasswordResetCode(email, code) {
        requireSupabaseConfig();
        const { data, error } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: cleanCode(code),
          type: "recovery",
        });
        if (error)
          throw new Error(
            authMessage(
              error,
              "That reset code is invalid or expired. Request a new code and try again.",
            ),
          );
        if (!data?.session)
          throw new Error(
            "Your session could not be started. Please try again.",
          );
        setSession(data.session);
      },
      async updatePassword(password) {
        requireSupabaseConfig();
        const { error } = await supabase.auth.updateUser({ password });
        if (error)
          throw new Error(
            authMessage(
              error,
              "We couldn't update your password. Request a new reset code and try again.",
            ),
          );
      },
      async signOut() {
        requireSupabaseConfig();
        await import("./push").then(m=>m.unregisterPush()).catch(()=>{});
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      },
    }),
    [session, loading, authLinkError, authLinkType],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
