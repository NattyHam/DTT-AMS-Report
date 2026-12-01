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
| 43 | DEF-2607-043 | inconsistent_format: '08_issue_rejected' / '09_duplicate defect' (lower case) -> only row 43 is flagged, with the correct spelling as suggestion |
| 44 | DEF-2607-044 | AI: Severity too low (outage rated Sev 4) |
| 45 | DEF-2607-045 | AI: Severity too high (typo rated Sev 1) |
| 46 | DEF-2607-046 | AI: Defect Type mismatch (access issue labelled UI Improvement -> 16) |
| 47 | DEF-2607-047 | AI: weak Immediate ('ok') and Long Term ('N/A') resolutions |
| 48 | DEF-2607-048 | AI: resolutions are not real fixes |
| 49 | DEF-2607-049 | AI: resolutions unrelated to the description |
| 50 | DEF-2607-050 | AI: Defect Type mismatch (user inquiry labelled System Interface -> 05) |
