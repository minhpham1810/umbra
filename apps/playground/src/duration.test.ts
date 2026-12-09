import { expect, it } from "vitest";
import { formatDuration } from "./duration.js";

it("uses the largest unit the duration reaches, with two decimals", () => {
  expect(formatDuration(0)).toBe("0.00 s");
  expect(formatDuration(12.4667)).toBe("12.47 s");
  expect(formatDuration(91.8)).toBe("1.53 mins");
  expect(formatDuration(2 * 3600 + 6 * 60)).toBe("2.10 hrs");
  expect(formatDuration(1.05 * 86400)).toBe("1.05 d");
  expect(formatDuration(30 * 86400)).toBe("30.00 d");
});

it("picks the unit after rounding, so a value never shows as 60.00 of a smaller unit", () => {
  expect(formatDuration(59.994)).toBe("59.99 s");
  expect(formatDuration(59.996)).toBe("1.00 mins");
  expect(formatDuration(60)).toBe("1.00 mins");
  expect(formatDuration(59.998 * 60)).toBe("1.00 hrs");
  expect(formatDuration(23.999 * 3600)).toBe("1.00 d");
});

it("shows a tick-counted time exactly", () => {
  expect(formatDuration(748 / 60)).toBe("12.47 s");
  expect(formatDuration(1 / 60)).toBe("0.02 s");
});

it("treats negative or invalid input as zero", () => {
  expect(formatDuration(-1)).toBe("0.00 s");
  expect(formatDuration(Number.NaN)).toBe("0.00 s");
});
