---
"transfer-pattern-planner": minor
---

Use a footpath only on the dates and within the hours it is open.

Queries and pattern generation walked links in `transfers.txt` on any date, and generation at any
hour. They now walk those open on the date, and set off on one between its `start_time` and
`end_time`: where it is shut they wait for it to open, that day or the next, after midnight only on a
link open the next date too. Of several footpaths for a pair a query takes the one arriving first.
This needs `@gb-transit/gtfs-loader` 1.9.0, `connection-scan-algorithm` 4.0.0 and
`raptor-journey-planner` 6.0.0.
