import { type AnyLeg, isTransfer } from "../journey/Journey.js";

/**
 * The legs of a journey, held as the last of them and the ones before it. Journeys which begin the
 * same way share those legs, so trying another leg copies none of them.
 */
export interface LegChain {
  leg: AnyLeg;
  previous: LegChain | null;
  length: number;
  /** how many of the legs are walks */
  walks: number;
}

export function addLeg(previous: LegChain | null, leg: AnyLeg): LegChain {
  return {
    leg,
    previous,
    length: (previous?.length ?? 0) + 1,
    walks: (previous?.walks ?? 0) + (isTransfer(leg) ? 1 : 0)
  };
}

/** The legs in the order travelled */
export function toLegs(chain: LegChain): AnyLeg[] {
  const legs: AnyLeg[] = new Array(chain.length);

  for (let link: LegChain | null = chain; link !== null; link = link.previous) {
    legs[link.length - 1] = link.leg;
  }

  return legs;
}
