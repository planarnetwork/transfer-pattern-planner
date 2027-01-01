import type { Transfer, Trip } from "@gb-transit/gtfs-loader";
import * as csa from "connection-scan-algorithm";
import * as raptor from "raptor-journey-planner";
import { describe, expect, it } from "vitest";
import { toGtfsData } from "../../../src/gtfs/GtfsLoader.js";
import { StopTable } from "../../../src/gtfs/StopTable.js";
import { DepartAfterQuery } from "../../../src/query/DepartAfterQuery.js";
import { feed, st, t, tf } from "../generate/util.js";

const DATE = new Date("2018-10-16T09:00:00");
const DAY = 24 * 60 * 60;
const at = (hours: number, minutes = 0) => hours * 3600 + minutes * 60;

/** A footpath of ten minutes from AAA to BBB, open from six to seven */
const morning: Transfer = { ...tf("AAA", "BBB", at(0, 10)), startTime: at(6), endTime: at(7) };

/** Trains from BBB to CCC every half hour until 32:00 */
const onward = Array.from({ length: 64 }, (_, i) => t(st("BBB", null, i * 1800 + 1), st("CCC", i * 1800 + 601, null)));

/** The first journey of those found, by walking to BBB and boarding there */
async function first(transfers: Transfer[], time: number): Promise<number[] | undefined> {
  const stops = new StopTable();
  const gtfs = toGtfsData(feed(onward, { AAA: transfers }), stops);
  const query = new DepartAfterQuery(gtfs, { getPatterns: () => [[stops.indexOf("BBB")]] });
  const [journey] = await query.plan(["AAA"], ["CCC"], DATE, time);

  return journey && [journey.departureTime, journey.arrivalTime];
}

describe("DepartAfterQuery with opening hours", () => {

  it.each([
    ["waits for it to open", at(5), at(6, 20) + 1, at(6, 40) + 1],
    ["sets off as it opens", at(6), at(6, 20) + 1, at(6, 40) + 1],
    ["sets off while it is open", at(6, 30), at(6, 50) + 1, at(7, 10) + 1],
    ["sets off as it closes", at(7), at(7), at(7, 40) + 1],
    ["waits for the next morning when it has closed", at(7, 1), at(30, 20) + 1, at(30, 40) + 1],
    ["sets off on it the next morning", at(30, 10), at(30, 20) + 1, at(30, 40) + 1]
  ])("%s", async (_, time, departureTime, arrivalTime) => {
    expect(await first([morning], time)).toEqual([departureTime, arrivalTime]);
  });

  it("takes whichever footpath of a pair arrives first", async () => {
    const slow = tf("AAA", "BBB", at(2));

    expect(await first([slow, morning], at(5))).toEqual([at(6, 20) + 1, at(6, 40) + 1]);
    expect(await first([morning, slow], at(8))).toEqual([at(8) + 1, at(10, 10) + 1]);
  });

});

const STATIONS = ["AAA", "BBB", "CCC", "DDD", "EEE"];
let seed = 1;
const random = (n: number) => {
  seed = (seed * 48271) % 2147483647;

  return seed % n;
};
const minutes = (from: number, to: number) => (from + random(to - from)) * 300;

/** Trains from four in the afternoon into the next morning, footpaths open at any time of day */
function randomFeed(): { trips: Trip[], transfers: Record<string, Transfer[]> } {
  const trips = Array.from({ length: 12 }, () => {
    let time = minutes(192, 408);
    const unvisited = [...STATIONS];

    return t(...Array.from({ length: 2 + random(3) }, () => {
      const call = st(unvisited.splice(random(unvisited.length), 1)[0], time, time);
      time += minutes(2, 12);

      return call;
    }));
  });
  const transfers: Record<string, Transfer[]> = {};

  for (let i = 0; i < 7; i++) {
    const [origin, destination] = [...STATIONS].sort(() => random(3) - 1);
    const limited = random(3) !== 0;
    const startTime = limited ? minutes(0, 276) : 0;
    const endTime = limited ? Math.min(startTime + minutes(0, 96), DAY - 1) : Number.MAX_SAFE_INTEGER;
    const transfer: Transfer = { origin, destination, duration: minutes(1, 6), startTime, endTime };

    if (random(3) === 0) {
      // the Tuesday searched, the Wednesday after it, or both
      const days = random(3);

      transfer.days = { 0: false, 1: false, 2: days !== 1, 3: days !== 0, 4: false, 5: false, 6: false };
    }

    transfers[origin] = [...transfers[origin] ?? [], transfer];
  }

  return { trips, transfers };
}

/** Every way of naming the stations changed at between two */
function allPatterns<T>(others: T[]): T[][] {
  return [[], ...others.flatMap(o => allPatterns(others.filter(x => x !== o)).map(rest => [o, ...rest]))];
}

describe("CSA, RAPTOR and transfer patterns", () => {

  // with no interchange times the three charge footpaths alike, so their times can be compared
  it("arrive as soon as each other over random feeds with opening hours", async () => {
    let compared = 0;

    for (let i = 0; i < 5000; i++) {
      const { trips, transfers } = randomFeed();
      const timetable = feed(trips, transfers);
      const destination = STATIONS[1 + random(STATIONS.length - 1)];
      const time = minutes(192, 312);

      const scan = csa.toGtfsData(timetable);
      const [byScan] = new csa.DepartAfterQuery(
        new csa.ConnectionScanAlgorithm(scan, new csa.ScanResultsFactory(scan)), new csa.JourneyFactory(scan)
      ).plan(["AAA"], [destination], DATE, time);

      const byRounds = new raptor.DepartAfterQuery(raptor.createNetwork(timetable), new raptor.JourneyFactory(), 1)
        .plan("AAA", destination, DATE, time);
      const soonest = byRounds.length === 0 ? undefined : Math.min(...byRounds.map(j => j.arrivalTime));

      // CSA gives a journey walked all the way, over footpaths with no hours, no times
      expect(byScan && (byScan.arrivalTime || soonest)).toBe(soonest);

      // a pattern answers with trains, so a journey walked all the way is not asked of it
      if (byScan === undefined || byScan.legs.every(leg => !("stopTimes" in leg))) {
        continue;
      }

      const stops = new StopTable();
      const gtfs = toGtfsData(timetable, stops);
      const between = allPatterns(STATIONS.filter(s => s !== "AAA" && s !== destination).map(s => stops.intern(s)));
      const found = await new DepartAfterQuery(gtfs, { getPatterns: () => between })
        .plan(["AAA"], [destination], DATE, time);

      expect(Math.min(...found.map(j => j.arrivalTime))).toBe(soonest);
      compared++;
    }

    expect(compared).toBeGreaterThan(1500);
  }, 60_000);

});
