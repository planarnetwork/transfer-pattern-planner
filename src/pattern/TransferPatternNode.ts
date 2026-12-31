import type { Duration, Time } from "@gb-transit/gtfs-loader";
import { type AnyLeg, isTransfer, type TimetableLeg, type Transfer } from "../journey/Journey.js";
import { addLeg, type LegChain, toLegs } from "./LegChain.js";
import type { JourneyLegs } from "./TransferPatternPlanner.js";

/**
 * One stop allow a transfer patterns path.
 */
export class TransferPatternNode {

  private timetableLegIndex: number = 0;

  constructor(
    public readonly timetableLegs: TimetableLeg[],
    private readonly transfers: Transfer[],
    public children: TransferPatternNode[],
    /** the time it takes to change at the station this node is, added on arriving here */
    public readonly interchange: Duration
  ) {}

  /**
   * The journeys that continue the existing legs from this node
   */
  public getJourneys(legs: AnyLeg[], departureTime: Time): JourneyLegs[] {
    const found: LegChain[] = [];

    this.addJourneys(legs.reduce<LegChain | null>(addLeg, null), departureTime, found);

    return found.map(toLegs);
  }

  /**
   * Using the existing legs find the next available leg that arrives at this node. Continue creating journeys for each
   * child node until there are none left and the pattern is complete, which is when the journey is added to those found.
   *
   * If a leg cannot be found nothing is added, nullifying the journey so far.
   */
  public addJourneys(legs: LegChain | null, departureTime: Time, found: LegChain[]): void {
    const leg = this.findLeg(departureTime);

    if (!leg) {
      return;
    }

    const extended = addLeg(legs, leg);

    if (this.children.length === 0) {
      found.push(extended);

      return;
    }

    const arrivalTime = isTransfer(leg)
      ? departureTime + leg.duration + this.interchange
      : leg.stopTimes[leg.stopTimes.length - 1].arrivalTime + this.interchange;

    for (const child of this.children) {
      child.addJourneys(extended, arrivalTime, found);
    }
  }

  /**
   * The next timetable leg, unless walking arrives sooner
   */
  private findLeg(departureTime: Time): AnyLeg | null {
    const leg = this.findTimetableLeg(departureTime);
    const transfer = this.findTransfer(departureTime);

    if (transfer === null || (leg !== null && arrivalOf(leg) <= departureTime + transfer.duration)) {
      return leg;
    }

    return transfer;
  }

  private findTimetableLeg(departureTime: Time): TimetableLeg | null {
    for (; this.timetableLegIndex < this.timetableLegs.length; this.timetableLegIndex++) {
      const leg = this.timetableLegs[this.timetableLegIndex];

      if (leg.stopTimes[0].departureTime >= departureTime) {
        return leg;
      }
    }

    return null;
  }

  /**
   * Unlike the timetable legs the footpaths are not in time order and a window that has not opened yet will open at a
   * later time, so there is no cursor to move: the list, which is short, is scanned in full every time.
   */
  public findTransfer(departureTime: Time): Transfer | null {
    return this.transfers.find(t => t.startTime <= departureTime && t.endTime >= departureTime) ?? null;
  }
}

export function arrivalOf(leg: TimetableLeg): Time {
  return leg.stopTimes[leg.stopTimes.length - 1].arrivalTime;
}
