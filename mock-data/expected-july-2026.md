Answer key for `defects-july-2026-with-issues.csv`. Rule checks are verified automatically by `npm test` (`tests/fixtures/july-2026.expected.json`); rows marked AI are measured by `npm run eval:ai`.
Edit the CSV in a text editor: saving it from Excel rewrites dates (it already turned row 75 into an Excel number).

| Row | Tracking ID | Expected result |
|---|---|---|
| 1 | Issue - 675001 | clean |
| 2 | Issue - 675002 | clean |
| 3 | Issue - 675003 | clean |
| 4 | Issue - 675004 | clean |
| 5 | Issue - 675005 | clean |
| 6 | Issue - 675006 | clean CR (Resolution Date empty is expected) |
| 7 | Issue - 675007 | clean |
| 8 | Issue - 675008 | clean |
| 9 | Issue - 675009 | clean open (Resolution Date empty is expected) |
| 10 | Issue - 675010 | clean |
| 11 | Issue - 675011 | clean CR |
| 12 | Issue - 675012 | clean |
| 13 | Issue - 675013 | clean open |
| 14 | Issue - 675014 | clean |
| 15 | Issue - 675015 | clean rejected |
| 16 | Issue - 675016 | clean open |
| 17 | Issue - 675017 | holiday check: 28-29 Jul are Thai holidays -> only 1 business day, must NOT be flagged |
| 18 | Issue - 675018 | weekend/holiday check: response 2 business hours, resolution 2 business days -> must NOT be flagged |
| 19 | Issue - 675019 | invalid_value: Severity 'Sev 5' |
| 20 | Issue - 675020 | invalid_value: unknown Status '06_Issue_On Hold' |
| 21 | Issue - 675021 | invalid_value: Defect Type '19_Performance' |
| 22 | Issue - 675022 | invalid_value: SLA 'Within SLA' |
| 23 | Issue - 675023 | invalid_value: Carry Forward 'Open' |
| 24 | Issue - 675024 | duplicate_id with row 25 |
| 25 | Issue - 675024 | duplicate_id with row 24 |
| 26 | Issue - 675026 | duplicate_row with row 27 (+ duplicate_id) |
| 27 | Issue - 675026 | duplicate_row with row 26 (+ duplicate_id) |
| 28 | Issue - 675028 | date_order: Assignment before Creation |
| 29 | Issue - 675029 | date_order: Respond before Creation |
| 30 | Issue - 675030 | date_order: Resolution before Creation |
| 31 | Issue - 675031 | month_mismatch: Month 'June' but created in July |
| 32 | Issue - 675032 | carry_forward_rule: CR but Carry Forward 'Closed' |
| 33 | Issue - 675033 | carry_forward_rule: non-CR Within but Carry Forward |
| 34 | Issue - 675034 | defect_type_mismatch: CR status but Defect Type 02 |
| 35 | Issue - 675035 | defect_type_mismatch: Defect Type 15 but Status not CR |
| 36 | Issue - 675036 | sla_resolution: Sev 2 resolved 5 business days later but SLA Within |
| 37 | Issue - 675037 | sla_response: Sev 1 responded after 4.5 clock hours but SLA Within |
| 38 | Issue - 675038 | sla_response: Sev 3-High responded after 14 business hours (weekend skipped) but SLA Within |
| 39 | Issue - 675039 | missing_potential: Closed but Resolution Date empty |
| 40 | Issue - 675040 | missing_unclassified: Company empty |
| 41 | Issue - 675041 | missing_unclassified: Status and Resolution Date both empty |
| 42 | Issue - 675042 | invalid_format: Resolution Date '31/6/2026' (no 31 June) |
| 43 | Issue - 675043 | inconsistent_format: '08_issue_rejected' / '09_duplicate defect' (lower case) -> also flags row 15 |
| 44 | Issue - 675044 | AI: Severity too low (outage rated Sev 4) |
| 45 | Issue - 675045 | AI: Severity too high (typo rated Sev 1) |
| 46 | Issue - 675046 | AI: Defect Type mismatch (access issue labelled UI Improvement -> 16) |
| 47 | Issue - 675047 | AI: weak Immediate ('ok') and Long Term ('N/A') resolutions |
| 48 | Issue - 675048 | AI: resolutions are not real fixes |
| 49 | Issue - 675049 | AI: resolutions unrelated to the description |
| 50 | Issue - 675050 | AI: Defect Type mismatch (user inquiry labelled System Interface -> 05) |
| 51 | Issue - 675051 | AI: Defect Type mismatch (user asks to change their own value -> 14, recorded as 12) |
| 52 | Issue - 675052 | AI: Defect Type mismatch (master data request -> 13, recorded as 12) |
| 53 | Issue - 675053 | AI: Unclear Description (vague) |
| 54 | Issue - 675054 | AI: Unclear Description (unusable) |
| 55 | Issue - 675055 | AI: Inconsistent Content (Immediate says user entry error, Long Term blames the source feed) |
| 56 | Issue - 675056 | AI: Inconsistent Content (Status Closed but resolutions say work not done) |
| 57 | Issue - 675057 | AI: Inconsistent Content (Status Rejected but a fix was delivered) |
| 58 | Issue - 675058 | invalid_value: Severity 'Sev3-High' (missing spaces) + duplicate_id with row 60 |
| 59 | Issue - 675059 | NO warning: '4 Security' is an accepted spelling of 04_Security/Authorization |
| 60 | Issue - 675058  | duplicate_id: 'Issue - 675058 ' (trailing space) is the same ID as row 58 |
| 61 |  | missing_unclassified: Tracking ID empty |
| 62 | Issue - 675062 | missing_unclassified: Company is only spaces |
| 63 | Issue - 675063 | missing_unclassified: Month is the text 'null' |
| 64 | Issue - 675064 | invalid_format: AMS Assignment Date '2026/07/15' |
| 65 | Issue - 675065 | NO warning: 12-hour times with PM are read correctly |
| 66 | Issue - 675066 | sla_resolution: Sev 1 resolved 2 business days later (target 1) |
| 67 | Issue - 675067 | NO warning: boundary, exactly 6 business days for Sev 3 - Medium |
| 68 | Issue - 675068 | sla_resolution: 7 business days for Sev 3 - Medium (one over the boundary) |
| 69 | Issue - 675069 | NO warning: Fri -> Tue is 2 business days (weekend skipped) |
| 70 | Issue - 675070 | sla_resolution: Fri 24 -> Fri 31 Jul is 3 business days (28-29 holidays skipped), Sev 2 target 2 |
| 71 | Issue - 675071 | NO warning: response is 2 business hours (Mon 17-18 + Thu 9-10; 28-29 Jul holidays) |
| 72 | Issue - 675072 | sla_response: Sev 4 first response after 18 business hours (target 9) |
| 73 | Issue - 675073 | sla_resolution: SLA says Beyond but it was resolved in 1 business day (target 6) -> suggest Within |
| 74 | Issue - 675074 | status_date_conflict: status is still open (02) but a Resolution Date is filled |
| 75 | Issue - 675075 | invalid_format: Creation Date/Time is the Excel number '46220.04167' (Excel turned '16/7/2026 25:00' into 17/7/2026 1:00) -> suggest 17/7/2026 1:00; message says date/SLA checks were skipped |
| 76 | Issue - 675076 | invalid_format: Respond Data/Time '31/6/2026 10:00' (June has 30 days) |
| 77 | Issue - 675077 | AI: Defect Type mismatch (future CR request -> 10_New Requirement) |
| 78 | Issue - 675078 | AI: Defect Type mismatch (failure at the source -> 18, recorded as 17) |
| 79 | Issue - 675079 | AI: Defect Type mismatch (migration -> 06, recorded as 12) |
| 80 | Issue - 675080 | AI: Severity too low (feed down for all units rated Sev 4) |
| 81 | Issue - 675081 | AI: Long Term only repeats the one-off fix (not_resolution) |
| 82 | Issue - 675082 | AI: Immediate is only a future plan (not_resolution) |
| 83 | Issue - 675083 | AI: Inconsistent Content (Immediate blames source API, Long Term treats it as user knowledge) |
| 84 | Issue - 675084 | NO AI warning expected: Thai text, consistent row (tests that Thai content is understood) |
| 85 | Issue - 675085 | AI: Defect Type mismatch (09 without any reference to another defect -> 02) |
| 86 | Issue - 675086 | AI: weak Immediate ('Fixed') and Long Term ('Monitor') |
