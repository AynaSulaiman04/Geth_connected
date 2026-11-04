// End-to-end checks for the 21 Oct client feedback that touches the API and the database:
// Open card rules, duplicate-send protection, the certificate switch, company settings, the
// summary field on the insight route, and disabling / deleting an account.
// Requires `npm run dev` running locally and the UAT seed accounts (`npm run seed:uat`).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const APP_URL = process.env.MOBILE_API_TEST_URL || "http://localhost:3000";
const PASSWORD = "GethDemo!2026";
const GIVER_EMAIL = "employee1@geth-demo.com";
const RECEIVER_EMAIL = "employee2@geth-demo.com";
const TEMP_EMAIL = `feedback-delete-${Date.now()}@geth-demo.com`;

function loadEnvFile() {
  const env = {};
  for (const line of readFileSync(resolve(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    env[key.trim()] = rest.join("=").trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

const env = loadEnvFile();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const results = [];
function record(step, ok, detail) {
  results.push({ step, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${detail}` : ""}`);
}

async function signIn(email) {
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error || !data.session) throw new Error(`Sign-in failed for ${email}: ${error?.message ?? "no session"}`);
  return { accessToken: data.session.access_token, userId: data.user.id };
}

async function api(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${APP_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // binary or non-JSON response
  }
  return { status: response.status, json, text, headers: response.headers };
}

async function profileByEmail(email) {
  const { data, error } = await admin.from("profiles").select("id, company_id, first_name, last_name").eq("email", email).maybeSingle();
  if (error || !data) throw new Error(`No profile for ${email}: ${error?.message ?? "not found"}`);
  return data;
}

async function openCardSlug() {
  const { data } = await admin
    .from("card_library")
    .select("qr_slug, category")
    .eq("active", true)
    .ilike("category", "Open%")
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error("No active Open card in card_library");
  return data.qr_slug;
}

async function main() {
  const giver = await profileByEmail(GIVER_EMAIL);
  const receiver = await profileByEmail(RECEIVER_EMAIL);
  const giverSession = await signIn(GIVER_EMAIL);
  const receiverSession = await signIn(RECEIVER_EMAIL);
  record("Sign in as giver and receiver", true);

  // --- Open card rules ---
  const openSlug = await openCardSlug();
  const missingFields = await api("/api/mobile/v1/recognitions/give", {
    method: "POST",
    token: giverSession.accessToken,
    body: { cardSlug: openSlug, receiverUserId: receiver.id, claimOrigin: "card_library", idempotencyKey: `open-missing-${Date.now()}` }
  });
  record(
    "Open card without own quality and sentence is rejected",
    missingFields.status === 400 && missingFields.json?.code === "OPEN_CARD_FIELDS_REQUIRED",
    `status ${missingFields.status}`
  );

  const openKey = `open-${Date.now()}`;
  const openBody = {
    cardSlug: openSlug,
    receiverUserId: receiver.id,
    claimOrigin: "card_library",
    customTitle: "Brave",
    customSentence: "You spoke up in the meeting when it mattered.",
    idempotencyKey: openKey
  };
  const openSend = await api("/api/mobile/v1/recognitions/give", { method: "POST", token: giverSession.accessToken, body: openBody });
  record("Open card with own quality and sentence is sent", openSend.status === 200 && openSend.json?.ok === true, `cardTitle ${openSend.json?.cardTitle}`);
  record("Open card keeps the giver's quality as its title", openSend.json?.cardTitle === "Brave");

  // --- Duplicate-send protection ---
  const retry = await api("/api/mobile/v1/recognitions/give", { method: "POST", token: giverSession.accessToken, body: openBody });
  record("Retry with the same key returns the first result", retry.status === 200 && retry.json?.ok === true);

  const { count: sameKeyRows } = await admin
    .from("recognition_events")
    .select("id", { count: "exact", head: true })
    .eq("giver_user_id", giver.id)
    .eq("idempotency_key", openKey);
  record("Retry does not create a second recognition", sameKeyRows === 1, `rows with key: ${sameKeyRows}`);

  // --- Company settings: release mode ---
  const settings = await api("/api/mobile/v1/company-settings", { token: giverSession.accessToken });
  record(
    "company-settings returns a release mode",
    settings.status === 200 && ["all", "monthly"].includes(settings.json?.cardReleaseMode),
    `mode ${settings.json?.cardReleaseMode}`
  );

  // --- Certificate: off by default, PDF when Superadmin switches it on ---
  const { data: company } = await admin.from("companies").select("id, enabled_insight_features").eq("id", receiver.company_id).single();
  const originalFeatures = company.enabled_insight_features;

  await admin.from("companies").update({ enabled_insight_features: { ...originalFeatures, certificate: false } }).eq("id", company.id);
  const locked = await api("/api/mobile/v1/certificate", { token: receiverSession.accessToken });
  record("Certificate is refused while Superadmin has it off", locked.status === 403, `status ${locked.status}`);

  await admin.from("companies").update({ enabled_insight_features: { ...originalFeatures, certificate: true } }).eq("id", company.id);
  const pdf = await api("/api/mobile/v1/certificate", { token: receiverSession.accessToken });
  const isPdf = typeof pdf.text === "string" && pdf.text.startsWith("%PDF");
  record("Certificate downloads as a PDF when switched on", pdf.status === 200 && isPdf, `status ${pdf.status}, ${pdf.text?.length ?? 0} bytes`);
  await admin.from("companies").update({ enabled_insight_features: originalFeatures }).eq("id", company.id);

  // --- Insight route returns a summary for the home card and the story ---
  const insight = await api("/api/mobile/v1/master-insight?locale=en", { token: receiverSession.accessToken });
  record("Insight route returns the story and a summary", insight.status === 200 && Array.isArray(insight.json?.signals) && "summary" in (insight.json ?? {}));

  // --- Disabled and deleted accounts ---
  const tempPassword = PASSWORD;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: TEMP_EMAIL,
    password: tempPassword,
    email_confirm: true
  });
  if (createError || !created.user) throw new Error(`Could not create temp user: ${createError?.message}`);
  await admin.from("profiles").insert({
    id: created.user.id,
    company_id: company.id,
    team_id: receiver.team_id ?? null,
    first_name: "Delete",
    last_name: "Test",
    email: TEMP_EMAIL,
    role: "employee",
    status: "active"
  });
  const temp = await signIn(TEMP_EMAIL);

  const beforeDisable = await api("/api/mobile/v1/company-settings", { token: temp.accessToken });
  record("New active account can use the mobile API", beforeDisable.status === 200);

  await admin.from("profiles").update({ status: "disabled" }).eq("id", created.user.id);
  const disabledCall = await api("/api/mobile/v1/company-settings", { token: temp.accessToken });
  record("Disabled account is refused by the mobile API", disabledCall.status === 403, `status ${disabledCall.status}`);

  await admin.from("profiles").update({ status: "active" }).eq("id", created.user.id);
  const deleted = await api("/api/mobile/v1/account", { method: "DELETE", token: temp.accessToken });
  record("In-app account deletion succeeds", deleted.status === 200 && deleted.json?.ok === true, `status ${deleted.status}`);

  const afterDelete = await api("/api/mobile/v1/company-settings", { token: temp.accessToken });
  record("Deleted account can no longer use its token", afterDelete.status === 401, `status ${afterDelete.status}`);

  const { data: leftover } = await admin.from("profiles").select("id").eq("id", created.user.id).maybeSingle();
  record("Deleted account's profile is gone", leftover === null);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed.`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error("FAIL  Script error:", error.message);
  process.exitCode = 1;
});
