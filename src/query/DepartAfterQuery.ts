import type { DateNumber, DayOfWeek, StopID, Time } from "@gb-transit/gtfs-loader";
import type { GtfsData } from "../gtfs/GtfsLoader.js";
import { type StopIdx, type StopTable, UNKNOWN_STOP } from "../gtfs/StopTable.js";
import type { Journey } from "../journey/Journey.js";
import { JourneyFactory } from "../journey/JourneyFactory.js";
import { TimetableLegRepository } from "../pattern/repository/TimetableLegRepository.js";
import { type LegChain, toLegs } from "../pattern/LegChain.js";
import type { TransferPatternRepository } from "../pattern/repository/TransferPatternRepository.js";
import { TransferRepository } from "../pattern/repository/TransferRepository.js";
import { TransferPatternFactory } from "../pattern/TransferPatternFactory.js";
import { type OriginDepartureTimes, TransferPatternPlanner } from "../pattern/TransferPatternPlanner.js";
import type { JourneyFilter } from "./JourneyFilter.js";
import { unbeaten } from "./MultipleCriteriaFilter.js";
import { JourneyTrimmer } from "./JourneyTrimmer.js";

/**
 * Search for journeys between a set of origin and destinations departing after a given time: the best
 * from any origin to any destination.
 *
 * Unless it is given filters of its own, the journeys are those a MultipleCriteriaFilter keeps, and
 * only those are built.
 *
 * A feed and the transfer patterns for it are all this needs, and both are loaded the same way
 * wherever this runs. They are read against one stop table, which is what lets them speak of a
 * station the same way, and the feed carries it here:
 *
 * ```
 * const stops = new StopTable();
 * const [gtfs, patterns] = await Promise.all([
 *   loadGTFSFromUrl("gtfs.zip").then(feed => toGtfsData(feed, stops)),
 *   loadTransferPatternsFromUrl("transfer-patterns.br", { stops })
 * ]);
 *
 * const query = new DepartAfterQuery(gtfs, patterns);
 * ```
 */
export class DepartAfterQuery {

  private readonly planner: TransferPatternPlanner;
  private readonly resultsFactory = new JourneyFactory();
  private readonly stops: StopTable;
  private readonly stations: GtfsData["stations"];

  constructor(
    gtfs: GtfsData,
    private readonly patterns: TransferPatternRepository,
    private readonly filters?: JourneyFilter[]
  ) {
    this.stops = gtfs.stops;
    this.stations = gtfs.stations;
    this.planner = new TransferPatternPlanner(
      new TransferPatternFactory(
        patterns,
        new TimetableLegRepository(gtfs.trips, gtfs.stops),
        new TransferRepository(gtfs.transfers),
        gtfs.interchange
      )
    );
  }

  /**
   * Plan a journey between the origin and destination set of stops on the given date and time. A station in both sets
   * is only used as an origin.
   */
  public async plan(origins: StopID[], destinations: StopID[], date: Date, time: Time): Promise<Journey[]> {
    const originStops = this.getStops(origins);
    const destinationStops = this.getStops(destinations).filter(stop => !originStops.includes(stop));

    // some repositories have to fetch the patterns of each origin before they can be searched
    await this.patterns.prepare?.(originStops);

    const originTimes: OriginDepartureTimes = new Map(originStops.map(stop => [stop, time]));
    const dateNumber = this.getDateNumber(date);
    const results = this.planner.search(originTimes, destinationStops, dateNumber, date.getDay() as DayOfWeek);
    const trimmer = new JourneyTrimmer(this.getCodes(originStops), this.getCodes(destinationStops), this.stations);

    if (this.filters === undefined) {
      return this.getBestJourneys(results, trimmer, dateNumber, time);
    }

    const journeys = results.map(legs => this.resultsFactory.getJourney(trimmer.trim(toLegs(legs)), dateNumber, time));

    // apply each filter to the results
    return this.filters.reduce((rs, filter) => filter.apply(rs), journeys);
  }

  /**
   * Return the journeys a MultipleCriteriaFilter would keep. The times are compared first as it is faster than creating
   * every journey.
   */
  private getBestJourneys(
    results: LegChain[],
    trimmer: JourneyTrimmer,
    date: DateNumber,
    time: Time
  ): Journey[] {
    const legs = unbeaten(results.map(result => this.resultsFactory.getTimes(result, date, time)))
      .map(times => toLegs(times.legs));
    const trimmedLegs = legs.map(l => trimmer.trim(l));
    const journeys = trimmedLegs.map(l => this.resultsFactory.getJourney(l, date, time));

    // a journey may be better than another once it has been trimmed, so they need comparing again
    return trimmedLegs.some((l, i) => l !== legs[i]) ? unbeaten(journeys) : journeys;
  }

  /**
   * Look up each stop once. They are sorted so the order they are given in doesn't affect the results.
   */
  private getStops(stops: StopID[]): StopIdx[] {
    const indexes = stops
      .map(stop => this.stops.indexOf(stop))
      .filter(stop => stop !== UNKNOWN_STOP);

    return [...new Set(indexes)].sort((a, b) => a - b);
  }

  private getCodes(stops: StopIdx[]): Set<StopID> {
    return new Set(stops.map(stop => this.stops.nameOf(stop)));
  }

  // read in local time to agree with getDay(), otherwise the date and the day of week can describe different days
  private getDateNumber(date: Date): number {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  }

}
