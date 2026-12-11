import assert from "node:assert/strict";
import test from "node:test";
import { DIVERGENCES, byDivergenceOrder } from "./divergence.ts";

test("divergence timeframes sort shortest to longest, then saved legacy values, then Not recorded", () => {
  const shuffled = ["D", "Not recorded", "London", "1h", "15m", "4h", "Asia", "30m"];
  assert.deepEqual([...shuffled].sort(byDivergenceOrder), ["15m", "30m", "1h", "4h", "D", "Asia", "London", "Not recorded"]);
  assert.deepEqual(DIVERGENCES, ["15m", "30m", "1h", "4h", "D"]);
});
