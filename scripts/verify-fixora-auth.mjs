const PROJECT_REF = "epnlgpakpkydkcfhjohl";
const CALLBACK_URL = "fixora://auth/callback";
const RESET_URL = "fixora://reset-password";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function inspectAuthConfig(config) {
  const siteUrl = typeof config.site_url === "string" ? config.site_url.trim() : "";
  let siteUrlValid = false;
  let siteUrlIsLocalhost = false;
  try {
    const parsed = new URL(siteUrl);
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    siteUrlValid = Boolean(parsed.protocol && hostname);
    siteUrlIsLocalhost = LOCAL_HOSTS.has(hostname) || hostname.endsWith(".localhost");
  } catch {
    // The report exposes only validation status, never the configured URL.
  }

  const rawAllowList = config.uri_allow_list;
  const allowList = Array.isArray(rawAllowList)
    ? rawAllowList.map((entry) => String(entry).trim()).filter(Boolean)
    : String(rawAllowList ?? "").split(/[\r\n,]+/).map((entry) => entry.trim()).filter(Boolean);
  const allowAllFixoraLinks = allowList.includes("fixora://**");
  const callbackAllowed = allowList.includes(CALLBACK_URL) || allowAllFixoraLinks;
  const resetAllowed = allowList.includes(RESET_URL) || allowAllFixoraLinks;
  const confirmationTemplate = String(config.mailer_templates_confirmation_content ?? "");
  const confirmationTemplateUsesConfirmationURL = /href\s*=\s*["']\s*\{\{\s*\.ConfirmationURL\s*\}\}\s*["']/i.test(confirmationTemplate);
  const confirmationTemplateHasLocalhost = /localhost|127\.0\.0\.1|\[::1\]/i.test(confirmationTemplate);
  const sessionSinglePerUser = config.sessions_single_per_user === true;

  const passed = Boolean(siteUrl) && siteUrlValid && !siteUrlIsLocalhost &&
    callbackAllowed && resetAllowed && confirmationTemplateUsesConfirmationURL &&
    !confirmationTemplateHasLocalhost;
  return {
    passed,
    siteUrlConfigured: Boolean(siteUrl),
    siteUrlValid,
    siteUrlIsLocalhost,
    callbackAllowed,
    resetAllowed,
    confirmationTemplateUsesConfirmationURL,
    confirmationTemplateHasLocalhost,
    sessionSinglePerUser,
  };
}

function assert(condition, message) {
  if (!condition) throw new Error("Self-test failed: " + message);
}

if (process.argv.includes("--self-test")) {
  const good = inspectAuthConfig({
    site_url: "fixora://auth/callback",
    uri_allow_list: "fixora://auth/callback,fixora://reset-password",
    mailer_templates_confirmation_content: '<a href="{{ .ConfirmationURL }}">Confirm</a>',
    sessions_single_per_user: false,
  });
  assert(good.passed, "valid app deep links and confirmation template should pass");
  const bad = inspectAuthConfig({
    site_url: "http://localhost:3000",
    uri_allow_list: "fixora://auth/callback",
    mailer_templates_confirmation_content: '<a href="{{ .SiteURL }}/auth/v1/verify">Confirm</a>',
  });
  assert(!bad.passed && bad.siteUrlIsLocalhost && !bad.resetAllowed && !bad.confirmationTemplateUsesConfirmationURL,
    "localhost site URL, missing reset redirect, and site-url template should fail");
  console.log("Fixora Auth config self-test passed.");
  process.exit(0);
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function safeAuthErrorCode(value) {
  const allowed = new Set(["sign_in_unavailable", "invalid_credentials", "email_not_confirmed", "invalid_request"]);
  return allowed.has(value) ? value : "other";
}

const requiredSecrets = [
  "SUPABASE_ACCESS_TOKEN",
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "FIXORA_CEO_TEST_PASSWORD",
];
const missingSecrets = requiredSecrets.filter((name) => !process.env[name]);
if (missingSecrets.length) {
  console.error("Missing required GitHub Actions secrets: " + missingSecrets.join(", "));
  process.exit(1);
}

const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL.replace(/\/+$/, "");
let parsedProjectUrl;
try {
  parsedProjectUrl = new URL(projectUrl);
} catch {
  console.error("The configured Supabase project URL is invalid.");
  process.exit(1);
}
if (parsedProjectUrl.hostname !== PROJECT_REF + ".supabase.co") {
  console.error("The configured Supabase URL does not match the Fixora project reference.");
  process.exit(1);
}

const managementUrl = "https://api.supabase.com/v1/projects/" + PROJECT_REF + "/config/auth";
let authConfigResponse;
try {
  authConfigResponse = await fetch(managementUrl, {
    headers: { Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN },
    signal: AbortSignal.timeout(20000),
  });
} catch {
  console.error("Supabase Auth configuration request failed before receiving a response.");
  process.exit(1);
}
if (!authConfigResponse.ok) {
  console.error("Supabase Auth configuration request failed with HTTP " + authConfigResponse.status + ".");
  process.exit(1);
}
const authConfig = await readJson(authConfigResponse);
if (!authConfig || typeof authConfig !== "object") {
  console.error("Supabase Auth configuration response was not valid JSON.");
  process.exit(1);
}
const settings = inspectAuthConfig(authConfig);
console.log("AUTH_CONFIG_CHECK " + JSON.stringify(settings));
let allChecksPassed = settings.passed;

if (settings.sessionSinglePerUser) {
  console.log("CEO_SIGN_IN_CHECK " + JSON.stringify({ passed: false, skipped: "single-session policy may replace an existing session" }));
  process.exitCode = 1;
} else {
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let signInResponse;
  try {
    signInResponse = await fetch(projectUrl + "/functions/v1/username-auth", {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: "Bearer " + publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "sign-in",
        username: "ceo",
        password: process.env.FIXORA_CEO_TEST_PASSWORD,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    console.error("The deployed username-auth sign-in request failed before receiving a response.");
    process.exit(1);
  }

  const signInData = await readJson(signInResponse);
  const accessToken = typeof signInData?.access_token === "string" ? signInData.access_token : "";
  const refreshToken = typeof signInData?.refresh_token === "string" ? signInData.refresh_token : "";
  if (!signInResponse.ok || !accessToken || !refreshToken) {
    console.log("CEO_SIGN_IN_CHECK " + JSON.stringify({
      passed: false,
      httpStatus: signInResponse.status,
      errorCode: safeAuthErrorCode(signInData?.code),
      profileLookupSucceeded: false,
      accessTokenReturned: Boolean(accessToken),
      refreshTokenReturned: Boolean(refreshToken),
    }));
    process.exitCode = 1;
  } else {
    let accessTokenValidated = false;
    let refreshTokenValidated = false;
    try {
      const userResponse = await fetch(projectUrl + "/auth/v1/user", {
        headers: {
          apikey: publishableKey,
          Authorization: "Bearer " + accessToken,
        },
        signal: AbortSignal.timeout(20000),
      });
      const userData = await readJson(userResponse);
      accessTokenValidated = userResponse.ok && typeof userData?.id === "string";
    } catch {
      accessTokenValidated = false;
    }

    try {
      const refreshResponse = await fetch(projectUrl + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: "Bearer " + publishableKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
        signal: AbortSignal.timeout(20000),
      });
      const refreshData = await readJson(refreshResponse);
      refreshTokenValidated = refreshResponse.ok &&
        typeof refreshData?.access_token === "string" &&
        typeof refreshData?.refresh_token === "string";
    } catch {
      refreshTokenValidated = false;
    }

    const loginPassed = accessTokenValidated && refreshTokenValidated;
    console.log("CEO_SIGN_IN_CHECK " + JSON.stringify({
      passed: loginPassed,
      httpStatus: signInResponse.status,
      profileLookupSucceeded: true,
      accessTokenReturned: true,
      refreshTokenReturned: true,
      accessTokenValidated,
      refreshTokenValidated,
      tokenValuesLogged: false,
    }));
    if (!loginPassed) process.exitCode = 1;
  }
}

if (!settings.passed) process.exitCode = 1;
