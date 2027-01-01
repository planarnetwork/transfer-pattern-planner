import type { DateNumber, DayOfWeek } from "@gb-transit/gtfs-loader";
import type { InterchangeTimes } from "../gtfs/GtfsLoader.js";
import type { StopIdx } from "../gtfs/StopTable.js";
import type { TimetableLegRepository } from "./repository/TimetableLegRepository.js";
import type { TransferPatternRepository } from "./repository/TransferPatternRepository.js";
import type { TransferRepository } from "./repository/TransferRepository.js";
import { TransferPattern } from "./TransferPattern.js";
import { TransferPatternNode } from "./TransferPatternNode.js";

/**
 * Creates transfer patterns
 */
export class TransferPatternFactory {

  constructor(
    private readonly patternRepository: TransferPatternRepository,
    private readonly timetableLegRepository: TimetableLegRepository,
    private readonly transferRepository: TransferRepository,
    private readonly interchange: InterchangeTimes
  ) {}

  /**
   * Create a transfer pattern for every origin. Each transfer pattern may arrive at a different destination.
   *
   * The sets are places rather than lists of queries: a station in both is not a destination, and a
   * journey begins at the last origin it calls at and ends at the first destination. Every origin is
   * taken to be left at the same time.
   */
  public getTransferPatterns(
    origins: StopIdx[],
    destinations: StopIdx[],
    date: DateNumber,
    dow: DayOfWeek
  ): TransferPattern[] {
    const trees = new Map(origins.map(origin => [origin, { stop: origin, children: new Map() } as PatternTreeNode]));
    const targets = new Set(destinations.filter(destination => !trees.has(destination)));

    for (const origin of trees.keys()) {
      for (const destination of targets) {
        // a pair with no pattern between them is not an error, there is just no journey to plan
        for (const between of this.patternRepository.getPatterns(origin, destination)) {
          this.addPattern(trees, targets, [origin, ...between, destination]);
        }
      }
    }

    return [...trees.values()].map(tree => new TransferPattern(
      tree.stop,
      [...tree.children.values()].map(n => this.getPatternNode(n, date, dow))
    ));
  }

  /**
   * Add the part of a pattern that runs from the last origin it calls at to the first destination, to
   * the tree of that origin. So no journey walks from one origin to another or from one destination
   * to another, and none is lost where the patterns between those two stations alone do not have it.
   */
  private addPattern(trees: Map<StopIdx, PatternTreeNode>, destinations: Set<StopIdx>, stops: StopIdx[]): void {
    const end = stops.findIndex(stop => destinations.has(stop));
    let start = end - 1;

    while (!trees.has(stops[start])) {
      start--;
    }

    let treeNode = trees.get(stops[start]) as PatternTreeNode;

    for (let i = start + 1; i <= end; i++) {
      let child = treeNode.children.get(stops[i]);

      if (child === undefined) {
        child = { stop: stops[i], parent: treeNode, children: new Map() };
        treeNode.children.set(stops[i], child);
      }

      treeNode = child;
    }
  }

  private getPatternNode(
    node: PatternTreeNode,
    date: DateNumber,
    dow: DayOfWeek
  ): TransferPatternNode {
    const timetableLegs = this.timetableLegRepository.getLegs(node.parent.stop, node.stop, date, dow);
    const transfers = this.transferRepository.getTransfers(node.parent.stop, node.stop, date);

    return new TransferPatternNode(
      timetableLegs,
      transfers,
      [...node.children.values()].map(n => this.getPatternNode(n, date, dow)),
      this.interchange[node.stop] ?? 0,
      date
    );
  }

}

interface PatternTreeNode {
  stop: StopIdx,
  parent: PatternTreeNode,
  children: Map<StopIdx, PatternTreeNode>
}
