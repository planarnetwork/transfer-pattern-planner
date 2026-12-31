import { describe, expect, it } from "vitest";
import type { Journey } from "../../../src/journey/Journey.js";
import { MultipleCriteriaFilter, unbeaten } from "../../../src/query/MultipleCriteriaFilter.js";
import { tr } from "../util.js";

describe("unbeaten", () => {

  it("keeps what the filter keeps with its default criteria, in the same order", () => {
    let state = 1;
    const next = (below: number) => {
      state = (state * 48271) % 2147483647;

      return state % below;
    };

    for (let n = 0; n < 500; n++) {
      // times in a small range, so that there are many ties
      const journeys = Array.from({ length: next(30) }, (_, i): Journey => {
        const departureTime = next(6);

        return {
          origin: `${i}`,
          destination: "B",
          departureTime,
          arrivalTime: departureTime + next(6),
          legs: Array.from({ length: 1 + next(4) }, () => tr("A", "B", 1))
        };
      });

      expect(unbeaten(journeys.slice())).toEqual(new MultipleCriteriaFilter().apply(journeys.slice()));
    }
  });

});
