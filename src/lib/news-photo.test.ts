import { expect, it } from "vitest";
import { fitPhoto } from "./news-photo";

it("shrinks the longest side to 1600 and never enlarges", () => {
  expect(fitPhoto(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(fitPhoto(1000, 5000)).toEqual({ width: 320, height: 1600 });
  expect(fitPhoto(800, 600)).toEqual({ width: 800, height: 600 });
});
