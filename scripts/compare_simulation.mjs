import assert from "node:assert/strict";
import { SCENARIOS, simulationTick } from "../frontend/src/simulation.js";

const comparisons = [];
for (const interval of [4, 8, 20]) {
  for (const profile of Object.keys(SCENARIOS)) {
    const config = { interval, rate: 24, profile, duration: 60 };
    const ticks = Array.from({ length: config.duration }, (_, i) => simulationTick(i + 1, config));
    const bursts = ticks.filter((tick) => tick.label === profile && tick.second % interval === 0);
    const expectedStarts = Array.from({ length: Math.floor(config.duration / interval) }, (_, i) => (i + 1) * interval);
    assert.deepEqual(bursts.map((tick) => tick.second), expectedStarts);
    assert(ticks.every((tick) => tick.total === tick.normal + tick.flagged));
    const malformed = ticks.filter((tick) => tick.label === "Malformed request");
    assert(malformed.every((tick) => tick.flagged === 1));
    assert(ticks.filter((tick) => tick.label === profile).every((tick) => tick.sources === SCENARIOS[profile].sources));
    const sum = (field) => ticks.reduce((total, tick) => total + tick[field], 0);
    comparisons.push({
      ...config, bursts: bursts.length, malformed: malformed.length, normal: sum("normal"),
      suspicious: sum("flagged"), peak: Math.max(...ticks.map((tick) => tick.total)),
    });
  }
}
console.log(JSON.stringify({ mode: "Synthetic schedule, no model predictions", comparisons }, null, 2));
