# transfer-pattern-planner

## 3.4.0

### Minor Changes

- c556407: A query for sets of stations answers them as two places, and every query is several times faster.
  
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
- f18db54: Use a footpath only on the dates and within the hours it is open.
  
  Queries and pattern generation walked links in `transfers.txt` on any date, and generation at any
  hour. They now walk those open on the date, and set off on one between its `start_time` and
  `end_time`: where it is shut they wait for it to open, that day or the next, after midnight only on a
  link open the next date too. Of several footpaths for a pair a query takes the one arriving first.
  This needs `@gb-transit/gtfs-loader` 1.9.0, `connection-scan-algorithm` 4.0.0 and
  `raptor-journey-planner` 6.0.0.

## 3.3.0

### Minor Changes

- 96d6c15: Generate transfer patterns with the connection scan algorithm as well as raptor.
  `npm run patterns gtfs.zip 2026-09-15 transfer-patterns.br --algorithm=csa` scans with
  connection-scan-algorithm 3.1.0, and `ConnectionScanPatternQuery` is exported from
  `transfer-pattern-planner/generate` beside `TransferPatternQuery`, which both implement `PatternQuery`.
  `shareTimetable` and `readSharedTimetable` put a connection scan timetable for one date on
  SharedArrayBuffers for workers, and `StringResults.file` is public.
  
  Over the GB rail feed the two algorithms' patterns give the same journeys for 4,827 of 5,000 random
  queries, and the connection scan plans a day in 18s against raptor's 26s.
  
  The merge writes a bucket at a time rather than a line at a time, so a day's run takes about a minute
  rather than four, and brotli is given a size hint, which makes the file a fifth smaller.
  
  Two journeys are no longer lost, whichever algorithm made the patterns:
  - a pattern walks where that arrives before the next timetable leg, rather than taking the last train
    of the day between two stations a footpath also joins
  - a trip that calls at a station twice is boarded at the last call before the destination, rather
    than the first, which had the passenger ride the whole loop
  
  Requires @gb-transit/gtfs-loader 1.5.
