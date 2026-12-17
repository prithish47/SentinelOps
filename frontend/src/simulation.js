// This model produces aggregate counters and labels. It has no network I/O.
export const SCENARIOS = {
  DDoS: { title: "Distributed denial of service", count: 360, sources: 48 },
  DoS: { title: "Denial of service", count: 160, sources: 1 },
  PortScan: { title: "Port scan", count: 48, sources: 1 },
  BruteForce: { title: "Brute force", count: 32, sources: 3 },
};

export function simulationTick(second, { interval, rate, profile }) {
  const phase = second % interval;
  const attack = second >= interval && phase < 3;
  const isolated = !attack && second % Math.max(1, Math.floor(interval / 2)) === 0;
  const scenario = SCENARIOS[profile];
  const flagged = attack ? scenario.count * [0.5, 1, 0.25][phase] : isolated ? 1 : 0;
  const normal = Math.max(1, rate + [0, 3, -2, 1, -1][second % 5]);
  return {
    second, normal, flagged, total: normal + flagged,
    label: attack ? profile : isolated ? "Malformed request" : "Normal",
    sources: attack ? scenario.sources : isolated ? 1 : 0,
  };
}
