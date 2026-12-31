import type { StopID } from "@gb-transit/gtfs-loader";
import { type AnyLeg, isTransfer, type TimetableLeg } from "../journey/Journey.js";

/** A call of a journey: the leg it is on, and its place among the calls of that leg */
interface Call {
  leg: number;
  call: number;
}

/**
 * The legs from the last origin a train calls at to the first destination, which are the legs given
 * where none of them calls at either on the way. The walks of a journey need no such care, as no
 * pattern walks into an origin or on from a destination.
 *
 * `stations` names the station of each feed stop which is part of one.
 */
export function trimToGroups(
  legs: AnyLeg[],
  origins: Set<StopID>,
  destinations: Set<StopID>,
  stations: Map<StopID, StopID>
): AnyLeg[] {
  let boarding: Call | undefined;
  let alighting: Call | undefined;

  for (let i = 0; i < legs.length && alighting === undefined; i++) {
    const leg = legs[i];

    if (isTransfer(leg)) {
      continue;
    }

    for (let call = 0; call < leg.stopTimes.length && alighting === undefined; call++) {
      const { stop, pickUp, dropOff } = leg.stopTimes[call];
      const station = stationOf(stop, stations);

      if (dropOff && call > 0 && destinations.has(station)) {
        // arriving at the end of the last leg is where the journey ends anyway
        if (i < legs.length - 1 || call < leg.stopTimes.length - 1) {
          alighting = { leg: i, call };
        }
      }
      // nor is boarding at the start of the first leg a change to it
      else if (pickUp && call < leg.stopTimes.length - 1 && (i > 0 || call > 0) && origins.has(station)) {
        boarding = { leg: i, call };
      }
    }
  }

  if (boarding === undefined && alighting === undefined) {
    return legs;
  }

  const trimmed = legs.slice(0, alighting === undefined ? legs.length : alighting.leg + 1);

  if (alighting !== undefined) {
    const last = trimmed[alighting.leg] as TimetableLeg;
    const stopTimes = last.stopTimes.slice(0, alighting.call + 1);
    trimmed[alighting.leg] = { ...last, destination: stationOf(stopTimes[alighting.call].stop, stations), stopTimes };
  }

  if (boarding !== undefined) {
    const first = trimmed[boarding.leg] as TimetableLeg;
    const stopTimes = first.stopTimes.slice(boarding.call);
    trimmed[boarding.leg] = { ...first, origin: stationOf(stopTimes[0].stop, stations), stopTimes };
  }

  return trimmed.slice(boarding?.leg ?? 0);
}

function stationOf(stop: StopID, stations: Map<StopID, StopID>): StopID {
  return stations.get(stop) ?? stop;
}
