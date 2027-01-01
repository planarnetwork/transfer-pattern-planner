import type { Transfer } from "@gb-transit/gtfs-loader";
import { toGtfsData as toScanData } from "connection-scan-algorithm";
import { createNetwork } from "raptor-journey-planner";
import { describe, expect, it } from "vitest";
import { ConnectionScanPatternQuery } from "../../../src/generate/ConnectionScanPatternQuery.js";
import { readSharedTimetable, shareTimetable } from "../../../src/generate/SharedTimetable.js";
import { StringResults } from "../../../src/generate/StringResults.js";
import { TransferPatternQuery } from "../../../src/generate/TransferPatternQuery.js";
import { toGtfsData } from "../../../src/gtfs/GtfsLoader.js";
import { StopTable } from "../../../src/gtfs/StopTable.js";
import { TransferRepository } from "../../../src/pattern/repository/TransferRepository.js";
import { DepartAfterQuery } from "../../../src/query/DepartAfterQuery.js";
import { feed, st, t, tf } from "../generate/util.js";

const weekend = { 0: true, 1: false, 2: false, 3: false, 4: false, 5: false, 6: true };

// 16 October 2018 is a Tuesday and the 20th a Saturday
const tuesday = "2018-10-16";
const saturday = "2018-10-20";

/** A train from BBB to CCC, reached from AAA on foot by whichever of the transfers is open */
function walkThenTrain(...transfers: Transfer[]) {
  return feed([t(st("BBB", null, 1000), st("CCC", 1100, null))], { AAA: transfers });
}

/** The seconds walked by each journey found, which says which row was taken */
async function walked(timetable: ReturnType<typeof walkThenTrain>, date: string): Promise<number[]> {
  const stops = new StopTable();
  const gtfs = toGtfsData(timetable, stops);
  const query = new DepartAfterQuery(gtfs, { getPatterns: () => [[stops.indexOf("BBB")]] });
  const journeys = await query.plan(["AAA"], ["CCC"], new Date(`${date}T09:00:00`), 500);

  return journeys.map(journey => (journey.legs[0] as Transfer).duration);
}

const generators = {
  "connection scan": (timetable: ReturnType<typeof walkThenTrain>, date: Date) =>
    new ConnectionScanPatternQuery(toScanData(timetable)).plan("AAA", date),
  "connection scan of a shared timetable": (timetable: ReturnType<typeof walkThenTrain>, date: Date) =>
    new ConnectionScanPatternQuery(readSharedTimetable(shareTimetable(toScanData(timetable), date))).plan("AAA", date),
  "raptor": (timetable: ReturnType<typeof walkThenTrain>, date: Date) =>
    new TransferPatternQuery(createNetwork(timetable), () => new StringResults()).plan("AAA", date)
};

describe("DepartAfterQuery with transfers limited to some dates", () => {

  it("uses a weekend transfer on a Saturday and not on a Tuesday", async () => {
    const timetable = walkThenTrain({ ...tf("AAA", "BBB", 100), days: weekend });

    expect(await walked(timetable, tuesday)).toEqual([]);
    expect(await walked(timetable, saturday)).toEqual([100]);
  });

  it("uses a transfer from its first date to its last", async () => {
    const timetable = walkThenTrain({ ...tf("AAA", "BBB", 100), startDate: 20181016, endDate: 20181018 });

    expect(await walked(timetable, "2018-10-15")).toEqual([]);
    expect(await walked(timetable, "2018-10-16")).toEqual([100]);
    expect(await walked(timetable, "2018-10-18")).toEqual([100]);
    expect(await walked(timetable, "2018-10-19")).toEqual([]);
  });

  it("takes the row open on the date where a pair has several", async () => {
    const timetable = walkThenTrain(
      { ...tf("AAA", "BBB", 100), endDate: 20181017 },
      { ...tf("AAA", "BBB", 200), startDate: 20181018 }
    );

    expect(await walked(timetable, tuesday)).toEqual([100]);
    expect(await walked(timetable, saturday)).toEqual([200]);
  });

  it("uses an unlimited transfer on any date", async () => {
    const timetable = walkThenTrain(tf("AAA", "BBB", 100));

    expect(await walked(timetable, tuesday)).toEqual([100]);
    expect(await walked(timetable, saturday)).toEqual([100]);
  });

});

describe.each(Object.entries(generators))("patterns by %s", (_, generate) => {

  it("walks a weekend transfer only for a weekend date", () => {
    const timetable = walkThenTrain({ ...tf("AAA", "BBB", 100), days: weekend });

    expect(generate(timetable, new Date(tuesday))).toEqual([]);
    expect(generate(timetable, new Date(saturday))).toContain("AAABBBCCC");
  });

});

describe("TransferRepository", () => {

  const index = () => [new Map([[1, [{ ...tf("AAA", "BBB", 100), days: weekend }]]])];

  it("gives every transfer when no date is asked about", () => {
    expect(new TransferRepository(index()).getTransfers(0, 1)).toHaveLength(1);
  });

  it("filters once for a date", () => {
    const repository = new TransferRepository(index());

    expect(repository.getTransfers(0, 1, 20181016)).toEqual([]);
    expect(repository.getTransfers(0, 1, 20181016)).toBe(repository.getTransfers(0, 1, 20181016));
  });

});
