import type { Time } from "@gb-transit/gtfs-loader";
import type { LegChain } from "../pattern/LegChain.js";
import { type AnyLeg, isTransfer, type Journey } from "./Journey.js";

/**
 * Creates journeys from an array of legs.
 */
export class JourneyFactory {

  /**
   * Take the given legs and calculate the journey origin, destination, departureTime and arrivalTime
   */
  public getJourney(legs: AnyLeg[]): Journey {
    return {
      origin: legs[0].origin,
      destination: legs[legs.length - 1].destination,
      arrivalTime: this.getArrivalTime(legs),
      departureTime: this.getDepartureTime(legs),
      legs: legs
    };
  }

  /**
   * The departureTime and arrivalTime `getJourney` would give these legs, read without copying them
   * out, so that the journeys worth building can be chosen first.
   */
  public getTimes(chain: LegChain): JourneyTimes {
    let departureTime = 0;
    let arrivalTime: Time | undefined;
    let walkingBefore = 0;
    let walkingAfter = 0;

    for (let link: LegChain | null = chain; link !== null; link = link.previous) {
      const { leg } = link;

      if (isTransfer(leg)) {
        walkingBefore += leg.duration;
        walkingAfter += arrivalTime === undefined ? leg.duration : 0;
      }
      else {
        arrivalTime ??= leg.stopTimes[leg.stopTimes.length - 1].arrivalTime + walkingAfter;
        departureTime = leg.stopTimes[0].departureTime;
        walkingBefore = 0;
      }
    }

    return arrivalTime === undefined
      ? { departureTime: 0, arrivalTime: 0, legs: chain }
      : { departureTime: departureTime - walkingBefore, arrivalTime, legs: chain };
  }

  private getDepartureTime(legs: AnyLeg[]): Time {
    let transferDuration = 0;

    for (const leg of legs) {
      if (isTransfer(leg)) {
        transferDuration += leg.duration;
      }
      else {
        return leg.stopTimes[0].departureTime - transferDuration;
      }
    }

    return 0;
  }

  private getArrivalTime(legs: AnyLeg[]): Time {
    let transferDuration = 0;

    for (let i = legs.length - 1; i >= 0; i--) {
      const leg = legs[i];

      if (isTransfer(leg)) {
        transferDuration += leg.duration;
      }
      else {
        return leg.stopTimes[leg.stopTimes.length - 1].arrivalTime + transferDuration;
      }
    }

    return 0;
  }

}

/** What the default filter compares a journey by */
export interface JourneyTimes {
  departureTime: Time;
  arrivalTime: Time;
  legs: LegChain;
}
