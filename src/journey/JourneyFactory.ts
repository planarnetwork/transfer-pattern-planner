import {
  getTransferHours, isOpenAllDay, lastSetOffTime, setOffTime, type DateNumber, type Time
} from "@gb-transit/gtfs-loader";
import { addLeg, type LegChain, toLegs } from "../pattern/LegChain.js";
import { type AnyLeg, isTransfer, type Journey, type Transfer } from "./Journey.js";

/**
 * Creates journeys from an array of legs.
 */
export class JourneyFactory {

  /**
   * Take the given legs and calculate the journey origin, destination, departureTime and arrivalTime.
   * The date and time are those searched, which footpath hours depend on.
   */
  public getJourney(legs: AnyLeg[], date: DateNumber = 0, time: Time = 0): Journey {
    const { departureTime, arrivalTime } = this.getTimes(legs.reduce<LegChain | null>(addLeg, null)!, date, time);

    return {
      origin: legs[0].origin,
      destination: legs[legs.length - 1].destination,
      arrivalTime,
      departureTime,
      legs: legs
    };
  }

  /**
   * The departureTime and arrivalTime `getJourney` would give these legs, read without copying them
   * out, so that the journeys worth building can be chosen first.
   *
   * The times leave out interchange times. A journey made only of footpaths has none unless one of them
   * has opening hours, as it can be made whenever the passenger likes: with hours it departs when asked
   * and arrives after any waiting.
   */
  public getTimes(chain: LegChain, date: DateNumber = 0, time: Time = 0): JourneyTimes {
    let departureTime: Time | undefined;

    for (let link: LegChain | null = chain; link !== null; link = link.previous) {
      const { leg } = link;

      if (!isTransfer(leg)) {
        departureTime = leg.stopTimes[0].departureTime;
      }
      else if (departureTime !== undefined) {
        departureTime = lastSetOffTime(getTransferHours(leg, date), departureTime - leg.duration);
      }
    }

    if (departureTime !== undefined) {
      return { departureTime, arrivalTime: this.endOf(chain, date, time), legs: chain };
    }

    return toLegs(chain).every(leg => isOpenAllDay(getTransferHours(leg as Transfer, date)))
      ? { departureTime: 0, arrivalTime: 0, legs: chain }
      : { departureTime: time, arrivalTime: this.endOf(chain, date, time), legs: chain };
  }

  /**
   * When the chain is over: its last train's arrival and then the walks after it, or for one walked all
   * the way from the time given
   */
  private endOf(chain: LegChain | null, date: DateNumber, time: Time): Time {
    if (chain === null) {
      return time;
    }

    const { leg, previous } = chain;

    return isTransfer(leg)
      ? setOffTime(getTransferHours(leg, date), this.endOf(previous, date, time)) + leg.duration
      : leg.stopTimes[leg.stopTimes.length - 1].arrivalTime;
  }

}

/** What the default filter compares a journey by */
export interface JourneyTimes {
  departureTime: Time;
  arrivalTime: Time;
  legs: LegChain;
}
