import { getTransferHours, setOffTime, type DateNumber, type Duration, type Time } from "@gb-transit/gtfs-loader";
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
    public readonly interchange: Duration,
    private readonly date: DateNumber = 0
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
      ? this.arrivalOnFoot(leg, departureTime) + this.interchange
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

    if (transfer === null || (leg !== null && arrivalOf(leg) <= this.arrivalOnFoot(transfer, departureTime))) {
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
   * The footpath which arrives first, waiting for it to open if need be. They are not in time order, so
   * unlike the timetable legs there is no cursor to move: the list, which is short, is read in full.
   */
  public findTransfer(departureTime: Time): Transfer | null {
    let found: Transfer | null = null;
    let arrival = Number.MAX_SAFE_INTEGER;

    for (const transfer of this.transfers) {
      const by = this.arrivalOnFoot(transfer, departureTime);

      if (by < arrival) {
        found = transfer;
        arrival = by;
      }
    }

    return found;
  }

  /** When a footpath reached at the time ends */
  public arrivalOnFoot(transfer: Transfer, departureTime: Time): Time {
    return setOffTime(getTransferHours(transfer, this.date), departureTime) + transfer.duration;
  }
}

export function arrivalOf(leg: TimetableLeg): Time {
  return leg.stopTimes[leg.stopTimes.length - 1].arrivalTime;
}
