// Unit check for the card release rule (lib/company-card-categories.ts). Run with:
//   node --experimental-strip-types scripts/test-release-mode.mjs
import { applyReleaseMode, programmeMonthOf } from "../lib/company-card-categories.ts";

const all = { communication: true, creativity: true, competence: true, collegiality: true, open: true };
const start = "2026-01-15T10:00:00Z";
const at = (iso) => new Date(iso);
let failed = 0;
const check = (label, ok) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failed++; };
const open = (c) => Object.entries(c).filter(([, v]) => v).map(([k]) => k).join(",");

check("month 1 on the start day", programmeMonthOf(start, at("2026-01-15T12:00:00Z")) === 1);
check("still month 1 the day before the anniversary", programmeMonthOf(start, at("2026-02-14T12:00:00Z")) === 1);
check("month 2 on the anniversary", programmeMonthOf(start, at("2026-02-15T12:00:00Z")) === 2);
check("monthly, month 1: only Communication + Open", open(applyReleaseMode(all, "monthly", start, at("2026-01-20T00:00:00Z"))) === "communication,open");
check("monthly, month 2 adds Creativity", open(applyReleaseMode(all, "monthly", start, at("2026-02-20T00:00:00Z"))) === "communication,creativity,open");
check("monthly, month 4: the deck is complete", open(applyReleaseMode(all, "monthly", start, at("2026-04-20T00:00:00Z"))) === "communication,creativity,competence,collegiality,open");
check("monthly, month 9 stays complete", open(applyReleaseMode(all, "monthly", start, at("2026-09-20T00:00:00Z"))) === "communication,creativity,competence,collegiality,open");
check("all-at-once releases everything in month 1", open(applyReleaseMode(all, "all", start, at("2026-01-20T00:00:00Z"))) === "communication,creativity,competence,collegiality,open");
check("a category Superadmin switched off stays off", !applyReleaseMode({ ...all, creativity: false }, "all", start).creativity);
check("no start date counts as month 1", open(applyReleaseMode(all, "monthly", null)) === "communication,open");
process.exit(failed ? 1 : 0);
