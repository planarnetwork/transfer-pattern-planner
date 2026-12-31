import type { StopID } from "@gb-transit/gtfs-loader";
import { describe, expect, it } from "vitest";
import type { InterchangeTimes, TripCalls, TripIndex } from "../../../src/gtfs/GtfsLoader.js";
import type { StopIdx, StopTable } from "../../../src/gtfs/StopTable.js";
import type { AnyLeg, Transfer } from "../../../src/journey/Journey.js";
import { TimetableLegRepository } from "../../../src/pattern/repository/TimetableLegRepository.js";
import type { TransferPatternRepository } from "../../../src/pattern/repository/TransferPatternRepository.js";
import { TransferRepository } from "../../../src/pattern/repository/TransferRepository.js";
import { TransferPatternFactory } from "../../../src/pattern/TransferPatternFactory.js";
import { at, between, calls, st, stopsFor, tr } from "../util.js";

describe("TransferPatternFactory", () => {

  it("plans a pattern that changes at another origin from that origin", () => {
    const stops = stopsFor("BHM", "BHI", "EUS");
    const factory = createFactory(
      stops,
      // no pattern is stored from BHI, so this one is where its journey comes from
      [["BHM", "EUS", [["BHI"]]]],
      [
        calls(stops, st("BHM", 1000), st("BHI", 1015)),
        calls(stops, st("BHI", 1030), st("EUS", 1200))
      ]
    );

    const journeys = journeysOf(factory, stops, ["BHM", "BHI"], ["EUS"]);

    expect(journeys.map(route)).toEqual([["BHI-EUS"]]);
  });

  it("ends a pattern at the first destination it calls at", () => {
    const stops = stopsFor("NRW", "MYB", "EUS");
    const factory = createFactory(
      stops,
      // no pattern is stored to MYB, so this one is where its journey comes from
      [["NRW", "EUS", [["MYB"]]]],
      [
        calls(stops, st("NRW", 1000), st("MYB", 1200)),
        calls(stops, st("MYB", 1215), st("EUS", 1230))
      ]
    );

    const journeys = journeysOf(factory, stops, ["NRW"], ["EUS", "MYB"]);

    expect(journeys.map(route)).toEqual([["NRW-MYB"]]);
  });

  it("does not walk from one origin to another", () => {
    const stops = stopsFor("KGX", "STP", "LEI");
    const factory = createFactory(
      stops,
      [["KGX", "LEI", [["STP"]]]],
      [calls(stops, st("STP", 1100), st("LEI", 1200))],
      [tr("KGX", "STP", 60)]
    );

    expect(journeysOf(factory, stops, ["KGX"], ["LEI"]).map(route)).toEqual([["KGX-STP", "STP-LEI"]]);
    expect(journeysOf(factory, stops, ["KGX", "STP"], ["LEI"]).map(route)).toEqual([["STP-LEI"]]);
  });

  it("does not plan to a destination which is also an origin", () => {
    const stops = stopsFor("EUS", "MAN");
    const factory = createFactory(
      stops,
      [["EUS", "MAN", [[]]]],
      [calls(stops, st("EUS", 1000), st("MAN", 1200))]
    );

    expect(journeysOf(factory, stops, ["EUS", "MAN"], ["MAN"])).toEqual([]);
  });

});

/** Five minutes to change at any of the three stations these specs name */
const interchange: InterchangeTimes = [5, 5, 5];

/**
 * A factory that plans the given patterns against the given trips.
 */
function createFactory(
  stops: StopTable,
  patterns: [StopID, StopID, StopID[][]][],
  trips: TripCalls[],
  transfers: Transfer[] = []
): TransferPatternFactory {
  return new TransferPatternFactory(
    createPatternRepository(stops, patterns),
    new TimetableLegRepository(createTripIndex(trips), stops),
    new TransferRepository(between(stops, transfers.map(t => [t.origin, t.destination, [t]]))),
    interchange
  );
}

/**
 * A repository holding the given patterns, which are named in station codes so that a spec can say
 * what it means.
 */
function createPatternRepository(
  stops: StopTable,
  patterns: [StopID, StopID, StopID[][]][]
): TransferPatternRepository {
  const index = between<StopIdx[]>(
    stops,
    patterns.map(([origin, destination, stations]) => [
      origin,
      destination,
      stations.map(pattern => pattern.map(stop => at(stops, stop)))
    ])
  );

  return {
    getPatterns: (origin, destination) => index[origin]?.get(destination) ?? []
  };
}

function createTripIndex(trips: TripCalls[]): TripIndex {
  const index: TripIndex = [];

  for (const trip of trips) {
    const [origin, destination] = trip.stations;
    const byDestination = index[origin] ?? new Map();

    byDestination.set(destination, [trip]);
    index[origin] = byDestination;
  }

  return index;
}

/** The journeys of every origin's pattern, leaving them all at 1000 */
function journeysOf(factory: TransferPatternFactory, stops: StopTable, origins: StopID[], destinations: StopID[]) {
  const indexes = (codes: StopID[]) => codes.map(code => at(stops, code));
  const departures = new Map(indexes(origins).map(origin => [origin, 1000]));

  return factory
    .getTransferPatterns(indexes(origins), indexes(destinations), 20260908, 2)
    .flatMap(pattern => pattern.getJourneys(departures));
}

function route(legs: AnyLeg[]): string[] {
  return legs.map(l => `${l.origin}-${l.destination}`);
}
