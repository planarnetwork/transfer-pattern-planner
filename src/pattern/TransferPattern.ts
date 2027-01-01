import type { Time } from "@gb-transit/gtfs-loader";
import type { StopIdx } from "../gtfs/StopTable.js";
import { addLeg, type LegChain, toLegs } from "./LegChain.js";
import { arrivalOf, type TransferPatternNode } from "./TransferPatternNode.js";
import type { JourneyLegs, OriginDepartureTimes } from "./TransferPatternPlanner.js";

/**
 * The root of a series of TransferPatternNodes. Represents an abstract path between two stops.
 *
 * A pattern flattened back out of the TransferTreeRepository, for one query. TransferPath would say it
 * better.
 */
export class TransferPattern {

  constructor(
    private readonly stop: StopIdx,
    private readonly children: TransferPatternNode[]
  ) {}

  /**
   * Return a journey seed for every child
   */
  public getJourneys(originTimes: OriginDepartureTimes): JourneyLegs[] {
    const found: LegChain[] = [];

    this.addJourneys(originTimes, found);

    return found.map(toLegs);
  }

  /** The same journeys, added to those found without copying their legs out */
  public addJourneys(originTimes: OriginDepartureTimes, found: LegChain[]): void {
    const time = originTimes.get(this.stop) as Time;

    for (const node of this.children) {
      this.addJourneysFromNode(node, time, null, found);
    }
  }

  private addJourneysFromNode(
    node: TransferPatternNode,
    time: Time,
    walks: LegChain | null,
    found: LegChain[]
  ): void {
    // todo perf test: is this filter needed
    const timetableLegs = node.timetableLegs.filter(l => l.stopTimes[0].departureTime >= time);
    const transfer = node.findTransfer(time);
    const isWalkSooner = transfer !== null && node.children.length > 0
      && (timetableLegs.length === 0 || node.arrivalOnFoot(transfer, time) < arrivalOf(timetableLegs[0]));

    // every leg of a node arrives at the station the node is, so the interchange added on arriving
    // is the node's own rather than one looked up by where the leg ended. The walk goes first, as child
    // nodes are asked for legs in the order they are reached
    if (isWalkSooner) {
      const walked = addLeg(walks, transfer);

      for (const child of node.children) {
        this.addJourneysFromNode(child, node.arrivalOnFoot(transfer, time) + node.interchange, walked, found);
      }
    }

    if (node.children.length === 0) {
      for (const leg of timetableLegs) {
        found.push(addLeg(walks, leg));
      }

      return;
    }

    for (const child of node.children) {
      for (const leg of timetableLegs) {
        child.addJourneys(addLeg(walks, leg), arrivalOf(leg) + node.interchange, found);
      }
    }
  }
}
