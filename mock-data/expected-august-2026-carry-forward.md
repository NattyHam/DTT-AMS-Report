Answer key for `defects-august-2026-carry-forward.csv`, loaded **together with** `defects-july-2026-with-issues.csv` (select both files, or upload July and then use Add file).
Checked automatically by `npm test` (`tests/carry-over.test.ts`).

A defect still open at month end is listed again in the next month's file with the same Tracking ID and Creation Date/Time.
Those rows are one defect: each row gets an info "Carried Over", and statistics use only the August row.

| August row | Tracking ID | Expected result |
|---|---|---|
| 1 | Issue - 675006 | Carried over from July row 6 (CR moved from 14 to 16) |
| 2 | Issue - 675009 | Carried over from July row 9 (open in July, closed in August) |
| 3 | Issue - 675013 | Carried over from July row 13 (04 Ready for Retest -> 07 Closed) |
| 4 | Issue - 675016 | Carried over from July row 16, unchanged: NOT a Duplicate Row |
| 5 | Issue - 675001 | Carried over from July row 1; July row 1 gets "Closed but Listed Again" (closed in July, open again in August: reopened?) |
| 6 | Issue - 676001 | clean |
| 7 | Issue - 676002 | duplicate_id: same ID twice in the August file |
| 8 | Issue - 676002 | duplicate_id: same ID twice in the August file |
| 9 | Issue - 675003 | duplicate_id: ID of July row 3 reused for a different defect (different creation time) |
| 10 | Issue - 676003 | clean |
| 11 | Issue - 676004 | clean |

Not decided by the Carry Forward column: in this data, open issues within SLA are "Closed" there too, so a defect can come back next month even when that column says Closed.
