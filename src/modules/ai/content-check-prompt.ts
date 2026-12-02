/** Server-only: prompt and response parsing for the AI content check. */
import {
  ROOT_CAUSE_IDS,
  SEVERITIES,
  canonicalDefectType,
} from "@/modules/domain/defect-domain";
import {
  asArray,
  asEnum,
  asRecord,
  asString,
  asStringOrNull,
} from "@/lib/ai/json";

import {
  COHERENCE_GUIDANCE,
  DEFECT_TYPE_DEFINITIONS,
  DESCRIPTION_GUIDANCE,
  RESOLUTION_GUIDANCE,
  ROOT_CAUSE_GUIDE,
  SEVERITY_DEFINITIONS,
} from "./definitions";
import {
  COHERENCE_VERDICTS,
  DESCRIPTION_VERDICTS,
  RESOLUTION_VERDICTS,
  SEVERITY_VERDICTS,
  TYPE_VERDICTS,
  type ContentCheckItem,
  type ContentCheckResult,
} from "./content-check";

export const CONTENT_CHECK_SYSTEM_PROMPT = `
You are a senior AMS (application support) quality reviewer for an Archer GRC platform.
You review defect log rows and judge whether their CONTENT is consistent. Be strict but fair:
only flag a problem you can justify from the row text. When the text is too vague, say "unclear".

${DEFECT_TYPE_DEFINITIONS}

${SEVERITY_DEFINITIONS}

${RESOLUTION_GUIDANCE}

${DESCRIPTION_GUIDANCE}

${COHERENCE_GUIDANCE}

${ROOT_CAUSE_GUIDE}

For EVERY input row return one object with:
- id: copy the input id exactly.
- dt: Defect Type check -> {"v": "match"|"mismatch"|"unclear", "s": suggested defect type exactly as in the list (only when v is mismatch, else null), "r": reason}
- sev: Severity check -> {"v": "match"|"too_high"|"too_low"|"unclear", "s": suggested severity (only when too_high/too_low, else null), "r": reason}
- im: Immediate Resolution -> {"v": "valid"|"weak"|"unrelated"|"not_resolution"|"pending", "r": reason}
- lt: Long Term Resolution -> {"v": "valid"|"weak"|"unrelated"|"not_resolution"|"pending", "r": reason}
- ds: Description quality -> {"v": "clear"|"vague"|"unusable", "r": reason}
- coh: Coherence of the whole row -> {"v": "consistent"|"inconsistent"|"unclear", "r": reason naming the two fields that contradict}. Answer questions (A) and (B) from the coherence guide for every row; Status matters here.
- rc: one root cause group id.

Rules:
- "r" is ONE short sentence (max 20 words) naming the specific evidence. Use "" when v is match, valid, clear or consistent.
- When the description is unusable and the resolutions do not reveal the type either, dt is "unclear", not "mismatch".
- Judge the Defect Type from the description AND the resolutions together: what the team actually did often reveals the real type (e.g. "updated the role assignment" points to 16, "corrected the mapping in the migration script" points to 06). Only use resolutions you judge relevant; ignore unrelated ones. Ignore Status here: CR status is checked separately.
- Judge severity by the impact described, not by the defect type. Most descriptions do not state impact precisely: then sev is "match". Use too_high/too_low ONLY when the text states an impact that clearly belongs to another level (e.g. "all users cannot log in" rated Sev 4, or a typo rated Sev 1).
- Base rc on the description and on resolutions you judged valid; ignore resolutions that are unrelated.
- Status tells you whether the issue is open, closed, rejected or a CR; an empty resolution on an open issue is "pending".
- Reply with JSON only: {"results": [ ... ]}
`.trim();

export function buildContentCheckPrompt(items: ContentCheckItem[]): string {
  const rows = items.map((item) => ({
    id: item.id,
    description: item.description,
    defect_type: item.defectType || "(empty)",
    severity: item.severity || "(empty)",
    status: item.status || "(empty)",
    immediate_resolution: item.immediate || "(empty)",
    long_term_resolution: item.longTerm || "(empty)",
  }));

  return `Review these ${rows.length} defect rows:\n${JSON.stringify(rows)}`;
}

/** Validate the model reply; rows the model skipped or garbled are left out. */
export function parseContentCheckReply(
  reply: unknown,
  items: ContentCheckItem[]
): ContentCheckResult[] {
  const wanted = new Set(items.map((item) => item.id));
  const results: ContentCheckResult[] = [];

  asArray(asRecord(reply).results).forEach((raw) => {
    const r = asRecord(raw);
    const id = asString(r.id);
    if (!wanted.has(id)) return;
    wanted.delete(id);

    const dt = asRecord(r.dt);
    const sev = asRecord(r.sev);
    const im = asRecord(r.im);
    const lt = asRecord(r.lt);
    const ds = asRecord(r.ds);
    const coh = asRecord(r.coh);

    const suggestedType = asStringOrNull(dt.s);
    const item = items.find((i) => i.id === id)!;
    const suggested = canonicalDefectType(suggestedType);
    let typeVerdict = asEnum(dt.v, TYPE_VERDICTS, "unclear");
    // A "mismatch" that suggests the type already recorded is really a match.
    if (typeVerdict === "mismatch" && suggested && suggested === canonicalDefectType(item.defectType)) {
      typeVerdict = "match";
    }
    // A "mismatch" without a valid suggestion means the model could not tell the right type.
    if (typeVerdict === "mismatch" && !suggested) {
      typeVerdict = "unclear";
    }
    const suggestedSeverity = asStringOrNull(sev.s);

    results.push({
      id,
      defectType: {
        verdict: typeVerdict,
        suggested: typeVerdict === "mismatch" ? suggested : null,
        reason: asString(dt.r),
      },
      severity: {
        verdict: asEnum(sev.v, SEVERITY_VERDICTS, "unclear"),
        suggested:
          SEVERITIES.find((s) => s.toLowerCase() === suggestedSeverity?.toLowerCase()) ?? null,
        reason: asString(sev.r),
      },
      immediate: {
        verdict: asEnum(im.v, RESOLUTION_VERDICTS, "weak"),
        reason: asString(im.r),
      },
      longTerm: {
        verdict: asEnum(lt.v, RESOLUTION_VERDICTS, "weak"),
        reason: asString(lt.r),
      },
      // A missing answer is not a finding: default to the verdicts that raise no warning.
      description: {
        verdict: asEnum(ds.v, DESCRIPTION_VERDICTS, "clear"),
        reason: asString(ds.r),
      },
      coherence: {
        verdict: asEnum(coh.v, COHERENCE_VERDICTS, "unclear"),
        reason: asString(coh.r),
      },
      rootCause: asEnum(r.rc, ROOT_CAUSE_IDS, "unknown"),
    });
  });

  return results;
}
