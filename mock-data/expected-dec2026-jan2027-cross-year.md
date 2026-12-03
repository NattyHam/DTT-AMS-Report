Answer key for `defects-dec2026-jan2027-cross-year.csv`: rows that cross the year end, month values with a year, year typos and Excel date numbers.
Checked automatically by `npm test` (`tests/fixtures/cross-year.expected.json`). Edit the CSV in a text editor: saving it from Excel rewrites the dates.

| Row | Tracking ID | Expected result |
|---|---|---|
| 1 | Issue - 690001 | clean: Sev 3 - High over New Year; 31/12 and 1/1 are holidays and 2-3/1 a weekend, so 30/12 -> 6/1 is 3 business days (target 4) |
| 2 | Issue - 690002 | clean: Sev 2 response 30/12 16:00 -> 4/1 10:00 is 3 business hours (target 4); resolution 2 business days |
| 3 | Issue - 690003 | sla_resolution: Sev 2 30/12 -> 6/1/2027 is 3 business days (target 2) but SLA says Within |
| 4 | Issue - 690004 | clean: Sev 3 - Medium response 30/12 17:00 -> 4/1 16:00 is 8 business hours over the year end (target 9) |
| 5 | Issue - 690005 | sla_response: response 30/12 17:00 -> 5/1 10:00 is 11 business hours (target 9) |
| 6 | Issue - 690006 | clean: Month 'December 2026' (month with year) matches |
| 7 | Issue - 690007 | month_mismatch: Month 'December 2027' has the wrong year -> suggest December 2026 |
| 8 | Issue - 690008 | clean: Month 'Jan-27' is read as January 2027 |
| 9 | Issue - 690009 | month_mismatch: created 31/12/2026 23:30 but Month says January -> suggest December |
| 10 | Issue - 690010 | invalid_value: Month 'Janury' is not a month -> suggest January |
| 11 | Issue - 690011 | date_range: Resolution Date year 2072 (typo); no SLA warning on top of it |
| 12 | Issue - 690012 | date_range: Creation year 2207 (typo); date order, month and SLA checks are skipped |
| 13 | Issue - 690013 | date_range: Assignment Date in Buddhist year 2570 -> suggest 7/1/2027 |
| 14 | Issue - 690014 | date_order: Resolution Date 28/12/2026 is before creation 4/1/2027 (across the year end) |
| 15 | Issue - 690015 | invalid_format: Creation '4/1/2027 25:00' (hour 25) |
| 16 | Issue - 690016 | sla_resolution: Dec 2025 has no holiday calendar, so 31/12/2025 counts as a working day; message says so |
| 17 | Issue - 690017 | status_date_conflict: 19_Issue_Pending Review with a Resolution Date |
| 18 | Issue - 690018 | sla_resolution: SLA says Beyond but resolved in 2 business days over the year end (target 4) -> suggest Within |
| 19 | Issue - 690019 | clean: ISO creation date '2027-01-12 09:30' is accepted |
| 20 | Issue - 690020 | invalid_format: Resolution Date is the Excel number 46392 -> suggest 5/1/2027 |
| 21 | Issue - 690021 | clean CR carried forward over the year end (Resolution Date empty is expected) |
