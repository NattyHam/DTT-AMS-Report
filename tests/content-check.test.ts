/** How AI replies are validated and turned into warnings (no AI call is made). */
import { test } from "node:test";
import assert from "node:assert/strict";

import { contentCheckWarnings, type ContentCheckItem } from "@/modules/ai/content-check";
import { parseContentCheckReply } from "@/modules/ai/content-check-prompt";

const item: ContentCheckItem = {
  id: "a1",
  description: "User asks to change the loss type of their own event",
  defectType: "12_Data Issue",
  severity: "Sev 4",
  status: "07_Issue_Closed",
  immediate: "Changed the loss type",
  longTerm: "Explained the edit window to the unit",
};

const reply = (row: Record<string, unknown>) => ({ results: [{ id: "a1", ...row }] });

test("a type mismatch keeps the suggested type in its official spelling", () => {
  const [r] = parseContentCheckReply(reply({ dt: { v: "mismatch", s: "14 User's request", r: "asks for an action" } }), [item]);
  assert.equal(r.defectType.verdict, "mismatch");
  assert.equal(r.defectType.suggested, "14_User's Request");
});

test("a mismatch without a usable suggestion becomes unclear", () => {
  const [r] = parseContentCheckReply(reply({ dt: { v: "mismatch", s: "something else" } }), [item]);
  assert.equal(r.defectType.verdict, "unclear");
  assert.equal(r.defectType.suggested, null);
});

test("a mismatch that suggests the recorded type is a match", () => {
  const [r] = parseContentCheckReply(reply({ dt: { v: "mismatch", s: "12_Data Issue" } }), [item]);
  assert.equal(r.defectType.verdict, "match");
});

test("missing description / coherence answers raise no warning", () => {
  const [r] = parseContentCheckReply(reply({ dt: { v: "match" }, sev: { v: "match" }, im: { v: "valid" }, lt: { v: "valid" } }), [item]);
  assert.equal(r.description.verdict, "clear");
  assert.equal(r.coherence.verdict, "unclear");
  assert.deepEqual(contentCheckWarnings(0, item, r), []);
});

test("unknown ids and rows the model skipped are left out", () => {
  const results = parseContentCheckReply({ results: [{ id: "zzz", dt: { v: "match" } }] }, [item]);
  assert.deepEqual(results, []);
});

test("weak resolutions are info, unrelated ones are warnings; coherence is quieter when both resolutions are flagged", () => {
  const [r] = parseContentCheckReply(
    reply({
      dt: { v: "match" },
      sev: { v: "match" },
      im: { v: "weak", r: "vague" },
      lt: { v: "unrelated", r: "other topic" },
      coh: { v: "inconsistent", r: "contradiction" },
    }),
    [item]
  );
  const warnings = contentCheckWarnings(3, item, r);
  const level = (type: string) => warnings.find((w) => w.type === type)?.level;
  assert.equal(level("ai_immediate"), "info");
  assert.equal(level("ai_long_term"), "warning");
  assert.equal(level("ai_coherence"), "info");
  assert.ok(warnings.every((w) => w.rowIndex === 3 && w.byAI));
});
