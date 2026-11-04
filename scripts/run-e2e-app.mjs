// Runs the app end-to-end feature test on the iPhone simulator, with the company settings it needs.
//
// 1. Remembers the test employee's company settings (certificate switch, card release mode).
// 2. Switches the certificate on and the release mode to "all", so the app shows the premium
//    certificate row and the card-category overview.
// 3. Runs integration_test/e2e_features_test.dart with `flutter drive`; screenshots land in
//    E2E-screenshots/app.
// 4. Puts the original settings back, even if the test failed.
//
// Usage: node scripts/run-e2e-app.mjs <simulator-udid>
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const UDID = process.argv[2];
if (!UDID) {
  console.error("Usage: node scripts/run-e2e-app.mjs <simulator-udid>");
  process.exit(1);
}
const EMAIL = "employee1@geth-demo.com";

function loadEnv() {
  const env = {};
  for (const line of readFileSync(resolve(ROOT, ".env.local"), "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    env[key.trim()] = rest.join("=").trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

const env = loadEnv();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const { data: profile } = await admin.from("profiles").select("company_id").eq("email", EMAIL).single();
const { data: company } = await admin
  .from("companies")
  .select("id, enabled_insight_features, card_release_mode")
  .eq("id", profile.company_id)
  .single();

const original = {
  features: company.enabled_insight_features,
  releaseMode: company.card_release_mode
};

async function restore() {
  await admin
    .from("companies")
    .update({ enabled_insight_features: original.features, card_release_mode: original.releaseMode })
    .eq("id", company.id);
  console.log("Company settings restored.");
}

let exitCode = 1;
try {
  await admin
    .from("companies")
    .update({
      enabled_insight_features: { ...original.features, certificate: true },
      card_release_mode: "all"
    })
    .eq("id", company.id);
  console.log("Preconditions set: certificate on, release mode all.");

  const dartDefines = [
    `--dart-define=SUPABASE_URL=${env.NEXT_PUBLIC_SUPABASE_URL}`,
    `--dart-define=SUPABASE_ANON_KEY=${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
    "--dart-define=API_BASE_URL=http://localhost:3000"
  ];
  const result = spawnSync(
    "flutter",
    [
      "drive",
      "--driver=test_driver/integration_test.dart",
      "--target=integration_test/e2e_features_test.dart",
      "-d",
      UDID,
      ...dartDefines
    ],
    { cwd: resolve(ROOT, "mobile"), stdio: "inherit" }
  );
  exitCode = result.status ?? 1;
} finally {
  await restore();
}

process.exit(exitCode);
