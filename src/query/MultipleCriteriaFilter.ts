import type { Time } from "@gb-transit/gtfs-loader";
import { type AnyLeg, isTransfer, type Journey } from "../journey/Journey.js";
import type { LegChain } from "../pattern/LegChain.js";
import type { JourneyFilter } from "./JourneyFilter.js";

/**
 * Returns true if b arrives before or at the same time as a
 */
export const earliestArrival: FilterCriteria = (a, b) => b.arrivalTime <= a.arrivalTime;

/**
 * Returns true if b has the same or fewer changes than a
 */
export const leastChanges: FilterCriteria = (a, b) => b.legs.length <= a.legs.length;

/** What journeys are compared by, which is known before their legs are put together */
interface Comparable {
  departureTime: Time;
  arrivalTime: Time;
  legs: AnyLeg[] | LegChain;
}

/**
 * Sort by departure time ascending and arrival time descending as a tie breaker, so that of two
 * journeys with the same times the later one is that with fewer legs, then with fewer trains
 */
function byDepartureThenArrival(a: Comparable, b: Comparable): number {
  return a.departureTime !== b.departureTime
    ? a.departureTime - b.departureTime
    : b.arrivalTime !== a.arrivalTime
      ? b.arrivalTime - a.arrivalTime
      : b.legs.length - a.legs.length || walksIn(a) - walksIn(b);
}

/** Of the same number of legs, the more that are walks the fewer trains are taken */
function walksIn({ legs }: Comparable): number {
  return Array.isArray(legs) ? legs.filter(isTransfer).length : legs.walks;
}

/**
 * What a MultipleCriteriaFilter with its default criteria keeps, in the same order, found in one pass
 * from the last journey to the first rather than by comparing every pair.
 */
export function unbeaten<T extends Comparable>(journeys: T[]): T[] {
  journeys.sort(byDepartureThenArrival);

  // earliest[n] is the earliest arrival seen in at most n legs
  const earliest = [Infinity];
  const kept: T[] = [];

  for (let i = journeys.length - 1; i >= 0; i--) {
    const { arrivalTime, legs } = journeys[i];

    while (earliest.length <= legs.length) {
      earliest.push(earliest[earliest.length - 1]);
    }

    if (arrivalTime < earliest[legs.length]) {
      kept.push(journeys[i]);
    }

    for (let n = legs.length; n < earliest.length && arrivalTime < earliest[n]; n++) {
      earliest[n] = arrivalTime;
    }
  }

  return kept.reverse();
}

/**
 * Filters journeys based on a number of configurable criteria
 */
export class MultipleCriteriaFilter implements JourneyFilter {

  constructor(
    private readonly criteria: FilterCriteria[] = [earliestArrival, leastChanges]
  ) {}

  /**
   * Sort the journeys and then apply the criteria
   */
  public apply(journeys: Journey[]): Journey[] {
    journeys.sort(byDepartureThenArrival);

    return journeys.filter((a, i, js) => this.compare(a, i, js));
  }

  /**
   * Keeps the journey as long as there is no subsequent journey that is better in every regard.
   */
  private compare(journeyA: Journey, index: number, journeys: Journey[]): boolean {
    for (let j = index + 1; j < journeys.length; j++) {
      const journeyB = journeys[j];

      if (this.criteria.every(criteria => criteria(journeyA, journeyB))) {
        return false;
      }
    }

    return true;
  }
}

/**
 * Function that compares two journeys and returns true if the second is better than the first
 */
export type FilterCriteria = (a: Journey, b: Journey) => boolean;
