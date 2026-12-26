import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!projectUrl || !publishableKey) {
  console.error("Username check smoke test failed: Expo URL or publishable key is missing.");
  process.exit(1);
}

function createClientOptions() {
  return { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
}

const anonymousClient = createClient(projectUrl, publishableKey, createClientOptions());
const signupClient = createClient(projectUrl, publishableKey, createClientOptions());

function errorCode(error) {
  return typeof error?.code === "string" ? error.code : "unknown";
}

function fail(message, error) {
  const status = error?.context?.status || error?.status;
  const code = error ? errorCode(error) : "";
  console.error(message + (status ? " HTTP " + status : "") + (code ? " code " + code : "") + ".");
  process.exit(1);
}

function readSignupTestEmail() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) return "";
  try {
    const event = JSON.parse(readFileSync(eventPath, "utf8"));
    const email = event?.inputs?.test_email;
    return typeof email === "string" ? email.trim().toLowerCase() : "";
  } catch {
    return "";
  }
}

async function checkUsername(username) {
  return anonymousClient.functions.invoke("username-auth", {
    body: { action: "check-username", username },
  });
}

async function assertAvailability(username, expected, label) {
  const { data, error } = await checkUsername(username);
  if (error) fail("Username availability request failed for the " + label + " case", error);
  if (typeof data?.available !== "boolean") fail("Username availability response did not include a boolean result for the " + label + " case");
  if (data.available !== expected) fail("Username availability returned an unexpected result for the " + label + " case");
}

async function runSignupEndToEnd(email) {
  const authSource = readFileSync(new URL("../data/AuthContext.tsx", import.meta.url), "utf8");
  const hasAppDuplicateGate = authSource.includes('if (!usernameCheck.available) throw new Error("That username is already taken.");');
  const hasAppAuthSignup = authSource.includes("supabase.auth.signUp({");
  if (!hasAppDuplicateGate || !hasAppAuthSignup) fail("The app signup duplicate guard could not be verified");

  const username = "desmondgrace85";
  const mixedCaseUsername = username.split("").map((character, index) => index % 2 === 0 ? character.toUpperCase() : character.toLowerCase()).join("");

  await assertAvailability(username, true, "available username before signup");
  await assertAvailability(mixedCaseUsername, true, "case-insensitive available username before signup");

  const password = randomBytes(32).toString("hex") + "Aa9!";
  const { data, error } = await signupClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: "fixora://auth/callback",
      data: {
        full_name: "Fixora Signup Test",
        last_name: "Signup Test",
        username,
        location: "",
      },
    },
  });
  if (error) fail("Supabase Auth signup failed", error);
  const userId = data?.user?.id;
  if (typeof userId !== "string" || !userId) fail("Supabase Auth signup did not return a created user");

  let profile = null;
  let profileError = null;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !profile) {
    const result = await anonymousClient.schema("public").from("profiles").select("id,username").eq("id", userId).maybeSingle();
    if (result.error) {
      profileError = result.error;
      break;
    }
    profile = result.data;
    if (!profile) await new Promise((resolve) => setTimeout(resolve, 500));
  }

  const duplicateAnon = await checkUsername(mixedCaseUsername);
  const duplicateApp = await signupClient.functions.invoke("username-auth", {
    body: { action: "check-username", username: mixedCaseUsername },
  });
  const matchingProfile = Boolean(profile && profile.id === userId && String(profile.username || "").toLowerCase() === username);
  if (profileError) fail("Anonymous SELECT of the new public profile failed", profileError);
  if (!matchingProfile) fail("Auth user was created, but its matching public profile trigger row was not visible anonymously");
  if (duplicateAnon.error) fail("Anonymous duplicate username check failed", duplicateAnon.error);
  if (duplicateAnon.data?.available !== false) fail("The anonymous duplicate username check did not reject the signed-up username");
  if (duplicateApp.error) fail("The app-client duplicate username check failed", duplicateApp.error);
  if (duplicateApp.data?.available !== false) fail("The app-client duplicate username check did not reject the signed-up username");

  console.log("Signup end-to-end passed: available check, Auth user creation, anonymous profile-trigger verification, and duplicate rejection.");
}

async function runAvailabilitySmoke() {
  const availableUsername = "fxcheck_" + randomBytes(5).toString("hex");
  await assertAvailability(availableUsername, true, "available username");

  const { data: profiles, error } = await anonymousClient.schema("public").from("profiles").select("username").limit(1);
  if (error) fail("Unauthenticated public.profiles SELECT failed", error);
  const existingUsername = profiles?.[0]?.username;
  if (typeof existingUsername !== "string" || !existingUsername) {
    console.log("Username check smoke test passed: available case; duplicate case skipped because public.profiles has no visible rows.");
    return;
  }

  const mixedCaseExistingUsername = existingUsername.split("").map((character, index) => index % 2 === 0 ? character.toUpperCase() : character.toLowerCase()).join("");
  await assertAvailability(mixedCaseExistingUsername, false, "already-used username");
  console.log("Username check smoke test passed: anonymous SELECT, available username, and case-insensitive already-used username.");
}

const signupTestEmail = readSignupTestEmail();
if (signupTestEmail) await runSignupEndToEnd(signupTestEmail);
else await runAvailabilitySmoke();
