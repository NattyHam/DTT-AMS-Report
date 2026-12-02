/**
 * Business definitions given to the AI. Edit wording here only.
 */
import { ROOT_CAUSE_GROUPS } from "@/modules/domain/defect-domain";

export const DEFECT_TYPE_DEFINITIONS = `
DEFECT TYPE DEFINITIONS (the complete list of valid values):
01_Code/Enhancement - code/enhancement not previously implemented or delivered (new report, new customs code).
02_Configuration - system does the wrong thing because settings/rules/setup differ from the approved design; the code itself is fine.
03_UI Improvement - UI that does not exist yet, new UI features, version upgrade.
04_Security/Authorization - who can get in / see / do is not controlled properly: over-access, under-access, weak authentication (login, SSO, MFA), missing audit trail or data masking, expired API token.
05_User inquiry - questions or clarification on how to use the system or perform an action.
06_Data Migration Issues - migrated historical data is missing, incorrect, incomplete or not aligned with the source system (e.g. ServiceNow migration, wrong Business Line, wrong severity mapping).
07_System Interface - display errors, wrong field labels, layout issues, a field not appearing although configured.
08_Platform Limitation - something the platform cannot do in the first place.
09_Duplicate Defect - already logged; same symptom or root cause as another defect.
10_New Requirement - request logged to be considered as a Change Request in the near future.
11_Email Notification - a system-generated email does not behave as designed: not sent, wrong recipients, wrong time, wrong content, sent too often.
12_Data Issue - rules and settings are correct but the data inside is wrong, missing, duplicated, inconsistent or badly formatted.
13_Master Data Maintenance - create/update/delete master or reference data: organization hierarchy, risk taxonomy, users, departments, new user account, role update.
14_User's Request - request to perform an action in the system (e.g. change loss type or loss value).
15_Change Request - a formal Change Request.
16_Users Access Issue - one user's account or role assignment is wrong although roles/permissions are designed correctly (cannot log in, wrong role, missing role, keeps access that should be removed).
17_Data Feed Fault Internal - data feed fails from within the Archer system.
18_Data Feed Fault External - data feed fails at the source system (ServiceNow, Jira, Microsoft Sentinel).

DISAMBIGUATION HINTS:
- 12 vs 06: use 06 only when the problem comes from a migration.
- 16 vs 04: 16 is one user's wrong assignment; 04 is a control that is designed or working incorrectly.
- 17 vs 18: decide by where the feed failed (inside Archer vs the source system).
- 05 vs 14: 05 asks "how do I"; 14 asks the team to do something in the system.
- 01 vs 15 vs 10: 15 is a formal CR; 10 is a request that may become a CR; 01 is new functionality delivered as part of support.
- 12 vs 14: 14 when a user asks the team to change a value they or their unit own (change loss type/value, re-open a record, correct their own entry) and nothing in the system is broken; 12 when data is wrong because of an import, calculation, feed or another system problem.
- 12 vs 13: 13 is creating or updating master/reference data on request (users, org hierarchy, taxonomy lists); 12 is transactional data that is wrong.
- 02 vs 12: 02 when a rule, field setting or workflow is set up wrongly and produces wrong results; 12 when the setup is right but the stored values are wrong.
- 07 vs 03: 07 is something existing that displays wrongly; 03 is new or improved UI that did not exist before.
- 05 vs 09: 09 only when the text says it was already logged (refers to another defect); a repeated question is still 05.
- Judge the type by what was really wrong and what the team really did, not by keywords: "data" in the text does not make it 12.
`.trim();

export const DESCRIPTION_GUIDANCE = `
HOW TO JUDGE THE DESCRIPTION:
- clear: a reader can tell what is wrong or what is asked, and where (screen, report, feed, record type, user group).
- vague: on topic but missing what or where, so the defect cannot be reproduced or classified with confidence ("report error", "cannot use", "data wrong", "please check").
- unusable: says nothing about the problem (one or two words, "-", "test", "see email", only an ID or a name).
Short is fine when it is specific: "Typo in footer of home page" is clear.
`.trim();

export const COHERENCE_GUIDANCE = `
HOW TO JUDGE COHERENCE (coh). Answer these two questions; if either is YES, coh is "inconsistent":
(A) CAUSE: do Immediate and Long Term Resolution name DIFFERENT causes for the problem?
    e.g. Immediate "corrected the exchange rate the user typed in by mistake" + Long Term "added monitoring on the rate feed job" -> user entry error vs feed failure -> YES.
    e.g. Immediate "assigned the missing role to the user" + Long Term "fixed the approval email template" -> access vs notification -> YES.
(B) STATUS: does the Status contradict what the resolutions say happened?
    - Closed, but a resolution says the work is still in progress, not started, or waiting -> YES.
    - Rejected, but a resolution describes a fix that was built or deployed -> YES (a rejected issue should explain why it was rejected).
    - A resolution says it was a duplicate or just a how-to answer while the description reports a system fault -> YES.
- consistent: both answers are NO.
- unclear: not enough text to answer either question (both resolutions empty or pending).
Coherence is about contradictions BETWEEN fields. Do NOT use it when a resolution is merely vague, wrong, unrelated or empty: that is already reported by im / lt. Example: description "approval email not sent", Immediate "reset the user's password", Long Term "upgraded the database server" -> im and lt are "unrelated", coh is "consistent" (the resolutions are just off topic; they do not name competing causes, and Status agrees).
`.trim();

export const SEVERITY_DEFINITIONS = `
SEVERITY DEFINITIONS (valid values: Sev 1, Sev 2, Sev 3 - High, Sev 3 - Medium, Sev 4):
Sev 1 (Showstopper) - complete outage or failure of the system or a critical component, no workaround (all users cannot log in, no transactions possible).
Sev 2 (Major) - major defect impacting business functions; a workaround may exist but normal operations are significantly disrupted (users cannot submit new incidents; no escalation email for a significant high incident).
Sev 3 - High - minor functionality or display issue with HIGH business or user impact (large user group, time-sensitive, stakeholder-sensitive): key report shows wrong date format, no email notification received, duplicate records from migration.
Sev 3 - Medium - minor functionality or clarity issue with LOW impact; business operations are not blocked: rarely used screen has inconsistent date format, dashboard numbers differ from exported data.
Sev 4 (Minor) - cosmetic defects, typos, how-to questions, a language not displayed in some dashboard.
`.trim();

export const RESOLUTION_GUIDANCE = `
HOW TO JUDGE THE RESOLUTION FIELDS:
- Immediate Resolution = what was done now for THIS defect to restore service or work around it (fix, restart, data correction, workaround, answer to the user).
- Long Term Resolution = the preventive or permanent action so it does not happen again (root-cause fix, monitoring, validation, design or process change, training).
Verdicts:
- valid: a concrete action that fits the field's role AND addresses the described problem.
- weak: on topic but vague or generic ("fixed", "monitor", "will check") so a reader cannot tell what was done.
- unrelated: a concrete action, but about a different problem than the description (e.g. description is an expired API token, resolution restores an email trigger).
- not_resolution: not an action at all (placeholder, "-", "N/A", restates the problem), or the wrong role (Immediate only contains a future plan; Long Term only repeats the one-off fix).
- pending: empty or placeholder, and that is natural because the issue is still open, rejected, or a CR. A closed issue is never "pending".
`.trim();

export const ROOT_CAUSE_GUIDE = [
  "ROOT CAUSE GROUPS (pick the underlying reason it happened, not the defect type):",
  ...ROOT_CAUSE_GROUPS.map((g) => `- ${g.id}: ${g.label} - ${g.hint}`),
].join("\n");
