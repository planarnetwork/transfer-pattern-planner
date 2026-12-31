import type { DateNumber, DayOfWeek, ServiceCalendar } from "@gb-transit/gtfs-loader";
import { describe, expect, it } from "vitest";
import type { GtfsData } from "../../../src/gtfs/GtfsLoader.js";
import { DepartAfterQuery } from "../../../src/query/DepartAfterQuery.js";
import type { JourneyFilter } from "../../../src/query/JourneyFilter.js";
import { MultipleCriteriaFilter } from "../../../src/query/MultipleCriteriaFilter.js";
import { at, between, calls, st, stopsFor } from "../util.js";

describe("DepartAfterQuery", () => {

  it("asks the calendar for the local date when the UTC date is a day behind", async () => {
    const days: ServiceDay[] = [];
    const query = queryRecording(days);

    // 00:30 on Tuesday 8 September in London is still Monday 7 September in UTC
    await inTimezone("Europe/London", () => query.plan(["A"], ["B"], new Date("2026-09-08T00:30:00+01:00"), 1000));

    expect(days).toEqual([{ date: 20260908, dow: 2 }]);
  });

  it("asks the calendar for the local date when the UTC date is a day ahead", async () => {
    const days: ServiceDay[] = [];
    const query = queryRecording(days);

    // 20:00 on Tuesday 8 September in New York is already Wednesday 9 September in UTC
    await inTimezone("America/New_York", () => query.plan(["A"], ["B"], new Date("2026-09-08T20:00:00-04:00"), 1000));

    expect(days).toEqual([{ date: 20260908, dow: 2 }]);
  });

  it("returns the same journeys from a filter it is given as from its own", async () => {
    const stops = stopsFor("A", "B", "C");
    const trips = between(stops, [
      ["A", "C", [calls(stops, st("A", 1000), st("C", 1500)), calls(stops, st("A", 1100), st("C", 1400))]],
      ["B", "C", [calls(stops, st("B", 1200), st("C", 1400))]]
    ]);
    const gtfs: GtfsData = { trips, transfers: [], interchange: [], stops, feedStops: {}, stations: new Map() };
    const planWith = (filters?: JourneyFilter[]) => new DepartAfterQuery(gtfs, { getPatterns: () => [[]] }, filters)
      .plan(["A", "B"], ["C"], new Date("2026-09-08T12:00:00"), 900);

    const journeys = await planWith();

    expect(journeys.map(j => [j.origin, j.departureTime, j.arrivalTime])).toEqual([["B", 1200, 1400]]);
    expect(await planWith([new MultipleCriteriaFilter()])).toEqual(journeys);
    expect(await planWith([])).toHaveLength(3);
  });

  it("boards at the last origin and leaves at the first destination a train calls at", async () => {
    const stops = stopsFor("A", "B", "C", "D");
    // the patterns have the trip from A to D only, as though nothing were stored from B or to C
    const through = calls(stops, st("A", 1000), st("B", 1100), st("C", 1200), st("D", 1300));
    const trips = between(stops, [["A", "D", [through]]]);
    const gtfs: GtfsData = { trips, transfers: [], interchange: [], stops, feedStops: {}, stations: new Map() };
    const patterns = { getPatterns: (origin: number) => origin === at(stops, "A") ? [[]] : [] };

    const journeys = await new DepartAfterQuery(gtfs, patterns)
      .plan(["A", "B"], ["D", "C"], new Date("2026-09-08T12:00:00"), 900);

    expect(journeys.map(j => [j.origin, j.destination, j.departureTime, j.arrivalTime])).toEqual([["B", "C", 1100, 1200]]);
  });

  it("pads single digit months and days", async () => {
    const days: ServiceDay[] = [];
    const query = queryRecording(days);

    await inTimezone("Europe/London", () => query.plan(["A"], ["B"], new Date("2026-01-05T12:00:00Z"), 1000));

    expect(days).toEqual([{ date: 20260105, dow: 1 }]);
  });

});

interface ServiceDay {
  date: DateNumber,
  dow: DayOfWeek
}

/**
 * A query over a single trip from A to B, whose calendar records the day it is asked about.
 */
function queryRecording(days: ServiceDay[]): DepartAfterQuery {
  const stops = stopsFor("A", "B");
  const aToB = calls(stops, st("A", 1000), st("B", 1100));

  const gtfs: GtfsData = {
    trips: between(stops, [["A", "B", [{ ...aToB, trip: { ...aToB.trip, service: recordingCalendar(days) } }]]]),
    transfers: [],
    interchange: [],
    stops,
    feedStops: {},
    stations: new Map()
  };

  return new DepartAfterQuery(gtfs, { getPatterns: () => [[]] });
}

/**
 * A calendar that says yes to every day, and remembers which it was asked about.
 */
function recordingCalendar(days: ServiceDay[]): ServiceCalendar {
  const calendar: ServiceCalendar = {
    runsOn: (date, dow) => {
      days.push({ date, dow });

      return true;
    },
    dayEarlier: () => calendar
  };

  return calendar;
}

/**
 * Run with the machine clock in the given zone so that the local and UTC dates differ predictably,
 * whatever zone the machine running the test is in.
 */
async function inTimezone(timezone: string, fn: () => Promise<unknown>): Promise<void> {
  const original = process.env.TZ;
  process.env.TZ = timezone;

  try {
    await fn();
  }
  finally {
    if (original === undefined) {
      delete process.env.TZ;
    }
    else {
      process.env.TZ = original;
    }
  }
}
