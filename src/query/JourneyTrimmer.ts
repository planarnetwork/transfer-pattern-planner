import type { StopID, StopTime } from "@gb-transit/gtfs-loader";
import { type AnyLeg, isTransfer, type TimetableLeg } from "../journey/Journey.js";

/**
 * Trims journeys between groups of stations so they start at the last origin and end at the first destination that
 * they call at.
 */
export class JourneyTrimmer {

  constructor(
    private readonly origins: Set<StopID>,
    private readonly destinations: Set<StopID>,
    private readonly stations: Map<StopID, StopID>
  ) {}

  /**
   * Return the trimmed legs, or the legs given if there is nothing to trim
   */
  public trim(legs: AnyLeg[]): AnyLeg[] {
    let startLeg = 0;
    let startCall = 0;

    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];

      if (isTransfer(leg)) {
        continue;
      }

      for (let call = 0; call < leg.stopTimes.length; call++) {
        const { pickUp, dropOff } = leg.stopTimes[call];
        const station = this.getStation(leg.stopTimes[call]);

        if (call > 0 && dropOff && this.destinations.has(station)) {
          return this.trimStart(this.trimEnd(legs, i, call), startLeg, startCall);
        }

        if (call < leg.stopTimes.length - 1 && pickUp && this.origins.has(station)) {
          startLeg = i;
          startCall = call;
        }
      }
    }

    return this.trimStart(legs, startLeg, startCall);
  }

  /**
   * Remove everything after the given call
   */
  private trimEnd(legs: AnyLeg[], index: number, call: number): AnyLeg[] {
    const leg = legs[index] as TimetableLeg;

    if (index === legs.length - 1 && call === leg.stopTimes.length - 1) {
      return legs;
    }

    const destination = this.getStation(leg.stopTimes[call]);
    const stopTimes = leg.stopTimes.slice(0, call + 1);

    return [...legs.slice(0, index), { ...leg, destination, stopTimes }];
  }

  /**
   * Remove everything before the given call
   */
  private trimStart(legs: AnyLeg[], index: number, call: number): AnyLeg[] {
    if (index === 0 && call === 0) {
      return legs;
    }

    const leg = legs[index] as TimetableLeg;
    const origin = this.getStation(leg.stopTimes[call]);
    const stopTimes = leg.stopTimes.slice(call);

    return [{ ...leg, origin, stopTimes }, ...legs.slice(index + 1)];
  }

  private getStation({ stop }: StopTime): StopID {
    return this.stations.get(stop) ?? stop;
  }

}
