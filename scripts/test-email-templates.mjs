// Renders the user-facing emails in Dutch and English with the real templates and checks the Dutch ones
// contain no leftover English wording (client feedback: "all notifications and emails should be Dutch").
// No server, database or mail is involved. Node runs the .ts template files directly.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = resolve(process.cwd());
// Resolve the "@/..." path alias the project uses, so the templates can be imported as they are.
const hook = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return nextResolve(${JSON.stringify(pathToFileURL(root + "/").href)} + specifier.slice(2) + ".ts", context);
  }
  return nextResolve(specifier, context);
}`;
register("data:text/javascript," + encodeURIComponent(hook));

const templates = await import(pathToFileURL(resolve(root, "lib/mail/templates.ts")).href);

const results = [];
function check(step, ok, detail) {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${detail}` : ""}`);
}

// Phrases that must never appear in a Dutch email.
const ENGLISH_MARKERS = [
  "If the button does not work",
  "Open your dashboard",
  "Recognition received",
  "recognized you",
  "Sent to",
  "Sent by",
  "Recognize to energize",
  "Secure sign-in",
  "Reset password",
  "Sign in to your",
  "ignore it",
  "Your account",
  "Signing in as"
];

function checkDutch(name, html, text, subject) {
  const combined = `${subject}\n${text}\n${html}`;
  const leaked = ENGLISH_MARKERS.filter((marker) => combined.includes(marker));
  check(`${name}: no English wording in the Dutch email`, leaked.length === 0, leaked.length ? `found: ${leaked.join(", ")}` : "");
}

// Recognition email
const recognition = { recipientEmail: "ontvanger@example.com", giverName: "Tim Schobbe", cardTitle: "Betrouwbaar", personalNote: null, dashboardUrl: "https://geth.pro/nl/open-app?to=%2Femployee", acknowledgementPending: true };
checkDutch(
  "Recognition email",
  templates.getRecognitionEmailHtml({ ...recognition, locale: "nl" }),
  templates.getRecognitionEmailText({ ...recognition, locale: "nl" }),
  templates.getRecognitionEmailSubject("Tim Schobbe", "nl")
);
check("Recognition email (English) still English", templates.getRecognitionEmailHtml({ ...recognition, locale: "en" }).includes("Open your dashboard"));
check("Recognition email subject is Dutch", templates.getRecognitionEmailSubject("Tim Schobbe", "nl") === "Tim Schobbe heeft je erkend op GETH®");

// Magic link (login and signup)
for (const mode of ["login", "signup"]) {
  const input = { recipientEmail: "ontvanger@example.com", magicLink: "https://geth.pro/auth/callback?x=1", mode, displayName: "Jamie Smith" };
  checkDutch(
    `Magic link (${mode})`,
    templates.getMagicLinkEmailHtml({ ...input, locale: "nl" }),
    templates.getMagicLinkEmailText({ ...input, locale: "nl" }),
    templates.getMagicLinkEmailSubject(mode, "nl")
  );
  check(`Magic link (${mode}) default stays English`, templates.getMagicLinkEmailSubject(mode).includes("GETH®") && /sign-in|setup/i.test(templates.getMagicLinkEmailSubject(mode)));
}

// Password reset
const reset = { recipientEmail: "ontvanger@example.com", resetLink: "https://geth.pro/auth/callback?r=1" };
checkDutch(
  "Password reset",
  templates.getPasswordResetEmailHtml({ ...reset, locale: "nl" }),
  templates.getPasswordResetEmailText({ ...reset, locale: "nl" }),
  templates.getPasswordResetEmailSubject("nl")
);
check("Password reset default stays English", templates.getPasswordResetEmailSubject() === "Reset your GETH® password");

// Every link must survive into the email unchanged.
check("Reset link is present in the Dutch HTML", templates.getPasswordResetEmailHtml({ ...reset, locale: "nl" }).includes(reset.resetLink));

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
if (failed) process.exitCode = 1;
