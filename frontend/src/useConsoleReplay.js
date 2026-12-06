import { useEffect, useState } from "react";
import { streamUrl } from "./api";

const initial = { batches: [], incidents: [], total: 0, status: "connecting", detail: "" };

export function useConsoleReplay(enabled = true) {
  const [attempt, setAttempt] = useState(0);
  const [replay, setReplay] = useState(initial);

  useEffect(() => {
    if (!enabled) return;
    setReplay(initial);
    const params = new URLSearchParams({ loop: "false" });
    const source = new EventSource(streamUrl("/stream/live?" + params));
    source.addEventListener("batch", ({ data }) => {
      const { flows, stats, scoring_ms } = JSON.parse(data);
      const at = Date.now();
      const incidents = flows.flatMap((flow, i) => flow.is_attack
        ? [{ ...flow, at, id: "INC-" + String(stats.flows - flows.length + i + 1).padStart(4, "0") }]
        : []);
      setReplay((prev) => ({
        status: "live", detail: "", total: stats.flows,
        batches: [...prev.batches, { at, flows: flows.length, flagged: incidents.length, scoring_ms }]
          .filter((batch) => batch.at >= at - 300_000).slice(-1000),
        incidents: [...incidents.reverse(), ...prev.incidents].slice(0, 500),
      }));
    });
    source.addEventListener("complete", () => {
      source.close();
      setReplay((prev) => ({ ...prev, status: "complete" }));
    });
    source.addEventListener("error", (event) => {
      source.close();
      const detail = event.data ? JSON.parse(event.data).detail : "The replay feed is unavailable.";
      setReplay((prev) => ({ ...prev, status: "error", detail }));
    });
    return () => source.close();
  }, [attempt, enabled]);

  return { ...replay, retry: () => setAttempt((value) => value + 1) };
}

export const timeUTC = (ms, seconds = false) => new Date(ms).toLocaleTimeString("en-GB", {
  timeZone: "UTC", hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}),
});

const severityByClass = {
  Infiltration: "Critical", Botnet: "Critical", DDoS: "High", BruteForce: "High",
  WebAttack: "High", DoS: "Medium", PortScan: "Low",
};
export const severity = (flow) => severityByClass[flow.prediction] || "Medium";
export const levelOrder = ["Critical", "High", "Medium", "Low"];
export const incidentTitle = (flow) => ({
  PortScan: "Port scan detected", WebAttack: "Web attack detected", Botnet: "Botnet activity",
  BruteForce: "Brute force detected", Infiltration: "Infiltration detected",
  DDoS: "DDoS traffic detected", DoS: "DoS traffic detected",
})[flow.prediction] || flow.prediction;

export function replayMetrics(batches, seconds) {
  const latest = batches.at(-1)?.at;
  if (!latest) return { points: [], peak: 4, rate: null, latency: null };
  const window = batches.filter(({ at }) => at >= latest - seconds * 1000);
  const end = Math.floor(latest / 1000);
  const start = Math.max(Math.floor(window[0].at / 1000), end - seconds + 1);
  const points = Array.from({ length: end - start + 1 }, (_, i) => ({
    at: (start + i) * 1000, flows: 0, flagged: 0,
  }));
  for (const batch of window) {
    const point = points[Math.floor(batch.at / 1000) - start];
    if (!point) continue;
    point.flows += batch.flows;
    point.flagged += batch.flagged;
  }
  const completePoints = points.length > 2 ? points.slice(1, -1) : points;
  const rate = completePoints.reduce((total, point) => total + point.flows, 0) / completePoints.length;
  const samples = window.map((batch) => batch.scoring_ms).filter(Number.isFinite).sort((a, b) => a - b);
  const latency = samples.length ? samples[Math.ceil(samples.length * 0.95) - 1] : null;
  const peak = Math.max(4, Math.ceil(Math.max(...points.map((point) => point.flows)) / 4) * 4);
  return { points, peak, rate, latency };
}
