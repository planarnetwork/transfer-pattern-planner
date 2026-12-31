---
"transfer-pattern-planner": minor
---

A query for sets of stations answers them as two places, and every query is several times faster.

- A journey does not walk from one origin to another or from one destination to another. A train which
  calls at several is boarded at the last origin and left at the first destination, and a station in
  both sets is not a destination, so there are no more round trips. A pattern which runs through another
  member is planned as the part of it between the sets, so nothing is lost where that part was not
  stored by itself.
- The answer no longer depends on the order the stations are listed in.
- Of two journeys with the same times and number of legs, the one with fewer trains is kept. This
  changes some journeys between single stations, to one which walks where it used to take a train.
- Only the journeys that are kept are built. A query given its own filters, the default
  `MultipleCriteriaFilter` among them, builds every journey as before.

`TransferPatternFactory.getTransferPatterns` returns for an origin only the patterns that begin at it,
including those cut from another origin's, so it should be given every origin at once.
`TransferPatternPlanner.search`, `TransferPattern.addJourneys` and `TransferPatternNode.addJourneys`
give the journeys as a `LegChain`, without copying out the legs of each.
