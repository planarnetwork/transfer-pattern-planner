---
"transfer-pattern-planner": minor
---

Use a transfer only on the dates it is open.

A walk or link in `transfers.txt` may be limited to some dates and days of the week, which was
ignored. A query now picks a transfer open on its date, and patterns generated for a date walk only
the transfers open on it. This needs `@gb-transit/gtfs-loader` 1.8.0, which keeps those columns, with
`connection-scan-algorithm` 4.0.0 and `raptor-journey-planner` 6.0.0.
