import { expect, test } from "bun:test";
import { createChangeLogger } from "./changeLogger";

test("logs only changes, and again after a reset", () => {
  const lines: string[] = [];
  const logger = createChangeLogger((message) => lines.push(message));

  logger.log("a");
  logger.log("a");
  logger.log("b");
  logger.log("a");
  expect(lines).toEqual(["a", "b", "a"]);

  logger.reset();
  logger.log("a");
  expect(lines).toEqual(["a", "b", "a", "a"]);
});
