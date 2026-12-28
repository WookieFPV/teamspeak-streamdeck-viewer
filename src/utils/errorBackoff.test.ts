import { expect, test } from "bun:test";
import { createRepeatLogger, retryDelay } from "./errorBackoff";

test("retry delay doubles up to the maximum", () => {
  const delays = [1, 2, 3, 6, 7, 5000].map((n) => retryDelay(n, 2000, 60_000));
  expect(delays).toEqual([2000, 4000, 8000, 60_000, 60_000, 60_000]);
});

test("repeated errors are counted instead of logged", () => {
  const lines: string[] = [];
  const errors = createRepeatLogger((line) => lines.push(line), 3);
  errors.recovered();
  for (let i = 0; i < 6; i++) errors.error("refused", "refused + stack");
  expect(lines).toEqual([
    "refused + stack",
    "error repeated 3x so far: refused",
  ]);
  errors.error("timeout", "timeout + stack");
  errors.recovered();
  errors.recovered();
  expect(lines.slice(2)).toEqual([
    "previous error repeated 5x: refused",
    "timeout + stack",
    "recovered from error",
  ]);
});
