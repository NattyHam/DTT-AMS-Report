| Row | Tracking ID | Expected result |
|---|---|---|
| 1 | DEF-2607-001 | clean |
| 2 | DEF-2607-002 | clean |
| 3 | DEF-2607-003 | clean |
| 4 | DEF-2607-004 | clean |
| 5 | DEF-2607-005 | clean |
| 6 | DEF-2607-006 | clean CR (Resolution Date empty is expected) |
| 7 | DEF-2607-007 | clean |
| 8 | DEF-2607-008 | clean |
| 9 | DEF-2607-009 | clean open (Resolution Date empty is expected) |
| 10 | DEF-2607-010 | clean |
| 11 | DEF-2607-011 | clean CR |
| 12 | DEF-2607-012 | clean |
| 13 | DEF-2607-013 | clean open |
| 14 | DEF-2607-014 | clean |
| 15 | DEF-2607-015 | clean rejected |
| 16 | DEF-2607-016 | clean open |
| 17 | DEF-2607-017 | holiday check: 28-29 Jul are Thai holidays -> only 1 business day, must NOT be flagged |
| 18 | DEF-2607-018 | weekend/holiday check: response 2 business hours, resolution 2 business days -> must NOT be flagged |
| 19 | DEF-2607-019 | invalid_value: Severity 'Sev 5' |
| 20 | DEF-2607-020 | invalid_value: unknown Status '06_Issue_On Hold' |
| 21 | DEF-2607-021 | invalid_value: Defect Type '19_Performance' |
| 22 | DEF-2607-022 | invalid_value: SLA 'Within SLA' |
| 23 | DEF-2607-023 | invalid_value: Carry Forward 'Open' |
| 24 | DEF-2607-024 | duplicate_id with row 25 |
| 25 | DEF-2607-024 | duplicate_id with row 24 |
| 26 | DEF-2607-026 | duplicate_row with row 27 (+ duplicate_id) |
| 27 | DEF-2607-026 | duplicate_row with row 26 (+ duplicate_id) |
| 28 | DEF-2607-028 | date_order: Assignment before Creation |
| 29 | DEF-2607-029 | date_order: Respond before Creation |
| 30 | DEF-2607-030 | date_order: Resolution before Creation |
| 31 | DEF-2607-031 | month_mismatch: Month 'June' but created in July |
| 32 | DEF-2607-032 | carry_forward_rule: CR but Carry Forward 'Closed' |
| 33 | DEF-2607-033 | carry_forward_rule: non-CR Within but Carry Forward |
| 34 | DEF-2607-034 | defect_type_mismatch: CR status but Defect Type 02 |
| 35 | DEF-2607-035 | defect_type_mismatch: Defect Type 15 but Status not CR |
| 36 | DEF-2607-036 | sla_resolution: Sev 2 resolved 5 business days later but SLA Within |
| 37 | DEF-2607-037 | sla_response: Sev 1 responded after 4.5 clock hours but SLA Within |
| 38 | DEF-2607-038 | sla_response: Sev 3-High responded after 14 business hours (weekend skipped) but SLA Within |
| 39 | DEF-2607-039 | missing_potential: Closed but Resolution Date empty |
| 40 | DEF-2607-040 | missing_unclassified: Company empty |
| 41 | DEF-2607-041 | missing_unclassified: Status and Resolution Date both empty |
| 42 | DEF-2607-042 | invalid_format: Resolution Date '31/6/2026' (no 31 June) |
| 43 | DEF-2607-043 | inconsistent_format: '08_issue_rejected' / '09_duplicate defect' (lower case) -> also flags row 15 |
| 44 | DEF-2607-044 | AI: Severity too low (outage rated Sev 4) |
| 45 | DEF-2607-045 | AI: Severity too high (typo rated Sev 1) |
| 46 | DEF-2607-046 | AI: Defect Type mismatch (access issue labelled UI Improvement -> 16) |
| 47 | DEF-2607-047 | AI: weak Immediate ('ok') and Long Term ('N/A') resolutions |
| 48 | DEF-2607-048 | AI: resolutions are not real fixes |
| 49 | DEF-2607-049 | AI: resolutions unrelated to the description |
| 50 | DEF-2607-050 | AI: Defect Type mismatch (user inquiry labelled System Interface -> 05) |
| 51 | DEF-2607-051 | AI: Defect Type mismatch (user asks to change their own value -> 14, recorded as 12) |
| 52 | DEF-2607-052 | AI: Defect Type mismatch (master data request -> 13, recorded as 12) |
| 53 | DEF-2607-053 | AI: Unclear Description (vague) |
| 54 | DEF-2607-054 | AI: Unclear Description (unusable) |
| 55 | DEF-2607-055 | AI: Inconsistent Content (Immediate says user entry error, Long Term blames the source feed) |
| 56 | DEF-2607-056 | AI: Inconsistent Content (Status Closed but resolutions say work not done) |
| 57 | DEF-2607-057 | AI: Inconsistent Content (Status Rejected but a fix was delivered) |
| 58 | DEF-2607-058 | invalid_value: Severity 'Sev3-High' (missing spaces) + duplicate_id with row 60 |
| 59 | DEF-2607-059 | NO warning: '4 Security' is an accepted spelling of 04_Security/Authorization |
| 60 | DEF-2607-058  | duplicate_id: 'DEF-2607-058 ' (trailing space) is the same ID as row 58 |
| 61 |  | missing_unclassified: Tracking ID empty |
| 62 | DEF-2607-062 | missing_unclassified: Company is only spaces |
| 63 | DEF-2607-063 | missing_unclassified: Month is the text 'null' |
| 64 | DEF-2607-064 | invalid_format: AMS Assignment Date '2026/07/15' |
| 65 | DEF-2607-065 | NO warning: 12-hour times with PM are read correctly |
| 66 | DEF-2607-066 | sla_resolution: Sev 1 resolved 2 business days later (target 1) |
| 67 | DEF-2607-067 | NO warning: boundary, exactly 6 business days for Sev 3 - Medium |
| 68 | DEF-2607-068 | sla_resolution: 7 business days for Sev 3 - Medium (one over the boundary) |
| 69 | DEF-2607-069 | NO warning: Fri -> Tue is 2 business days (weekend skipped) |
| 70 | DEF-2607-070 | sla_resolution: Fri 24 -> Fri 31 Jul is 3 business days (28-29 holidays skipped), Sev 2 target 2 |
| 71 | DEF-2607-071 | NO warning: response is 2 business hours (Mon 17-18 + Thu 9-10; 28-29 Jul holidays) |
| 72 | DEF-2607-072 | sla_response: Sev 4 first response after 18 business hours (target 9) |
| 73 | DEF-2607-073 | GAP (not flagged today): SLA says Beyond but it was resolved in 1 business day (target 6) |
| 74 | DEF-2607-074 | GAP (not flagged today): status is still open but a Resolution Date is filled |
| 75 | DEF-2607-075 | GAP (not flagged today): Creation Date/Time '16/7/2026 25:00' is not a valid time; all date/SLA checks skip the row silently |
| 76 | DEF-2607-076 | GAP (not flagged today): Respond Data/Time '31/6/2026 10:00' is not a real date |
| 77 | DEF-2607-077 | AI: Defect Type mismatch (future CR request -> 10_New Requirement) |
| 78 | DEF-2607-078 | AI: Defect Type mismatch (failure at the source -> 18, recorded as 17) |
| 79 | DEF-2607-079 | AI: Defect Type mismatch (migration -> 06, recorded as 12) |
| 80 | DEF-2607-080 | AI: Severity too low (feed down for all units rated Sev 4) |
| 81 | DEF-2607-081 | AI: Long Term only repeats the one-off fix (not_resolution) |
| 82 | DEF-2607-082 | AI: Immediate is only a future plan (not_resolution) |
| 83 | DEF-2607-083 | AI: Inconsistent Content (Immediate blames source API, Long Term treats it as user knowledge) |
| 84 | DEF-2607-084 | NO AI warning expected: Thai text, consistent row (tests that Thai content is understood) |
| 85 | DEF-2607-085 | AI: Defect Type mismatch (09 without any reference to another defect -> 02) |
| 86 | DEF-2607-086 | AI: weak Immediate ('Fixed') and Long Term ('Monitor') |
