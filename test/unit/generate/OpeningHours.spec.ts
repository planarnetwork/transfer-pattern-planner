import type { Transfer } from "@gb-transit/gtfs-loader";
import { toGtfsData } from "connection-scan-algorithm";
import { createNetwork } from "raptor-journey-planner";
import { describe, expect, it } from "vitest";
import { ConnectionScanPatternQuery } from "../../../src/generate/ConnectionScanPatternQuery.js";
import { readSharedTimetable, shareTimetable } from "../../../src/generate/SharedTimetable.js";
import { StringResults } from "../../../src/generate/StringResults.js";
import { TransferPatternQuery } from "../../../src/generate/TransferPatternQuery.js";
import { feed, st, t, tf } from "./util.js";

const DATE = new Date("2018-10-16");
const at = (hours: number, minutes = 0) => hours * 3600 + minutes * 60;

/** A footpath of ten minutes from AAA to BBB, open from six to seven */
const morning: Transfer = { ...tf("AAA", "BBB", at(0, 10)), startTime: at(6), endTime: at(7) };

const train = (origin: string, destination: string, departure: number, arrival: number) =>
  t(st(origin, null, departure), st(destination, arrival, null));

const generators = {
  "the feed": (timetable: ReturnType<typeof feed>) => new ConnectionScanPatternQuery(toGtfsData(timetable)),
  "a shared timetable": (timetable: ReturnType<typeof feed>) =>
    new ConnectionScanPatternQuery(readSharedTimetable(shareTimetable(toGtfsData(timetable), DATE))),
  "raptor": (timetable: ReturnType<typeof feed>) =>
    new TransferPatternQuery(createNetwork(timetable), () => new StringResults())
};

describe.each(Object.entries(generators))("patterns with opening hours from %s", (_, generator) => {

  const patterns = (...trips: ReturnType<typeof train>[]) =>
    generator(feed(trips, { AAA: [morning] })).plan("AAA", DATE).sort();

  it("waits for a footpath to open", () => {
    expect(patterns(train("BBB", "CCC", at(6, 20), at(7)))).toContain("AAABBBCCC");
  });

  it("does not walk one for a train leaving before it opens", () => {
    expect(patterns(train("BBB", "CCC", at(5, 30), at(6)))).not.toContain("AAABBBCCC");
  });

  it("moves the search on past a footpath which closes long before its train", () => {
    const timetable = feed([train("BBB", "CCC", at(12), at(13))], { AAA: [morning] }, { BBB: 300 });

    expect(generator(timetable).plan("AAA", DATE)).toContain("AAABBBCCC");
  });

  it("searches on from its closing after walking it for a train long after", () => {
    const lines = patterns(
      train("BBB", "CCC", at(12), at(13)),
      // arrives after the train above, so only a search from after the footpath has closed finds it
      train("AAA", "DDD", at(9), at(10)),
      train("DDD", "CCC", at(13, 30), at(14))
    );

    expect(lines).toContain("AAABBBCCC");
    expect(lines).toContain("AAADDDCCC");
  });

});
