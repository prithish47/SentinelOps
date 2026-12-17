import { useEffect, useRef, useState } from "react";
import { Activity, FlaskConical, Heart, Play, RotateCcw, Search, ShieldAlert } from "lucide-react";
import { fetchDemoSamples, postPredict } from "../api";
import { SCENARIOS, simulationTick } from "../simulation";
import "./simulation-lab.css";

const DEFAULTS = { interval: 8, rate: 24, profile: "DDoS", duration: 45 };
const EMPTY_RUN = { points: [], total: 0, flagged: 0 };

function HoldReset({ onReset }) {
  const timer = useRef(null);
  const [holding, setHolding] = useState(false);
  const cancel = () => { clearTimeout(timer.current); timer.current = null; setHolding(false); };
  const start = () => {
    if (timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => { cancel(); onReset(); }, 700);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return <button type="button" className="sc-button lab-hold" data-holding={holding}
    onPointerDown={(event) => { if (event.button === 0) start(); }}
    onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onBlur={cancel}
    onKeyDown={(event) => { if ([" ", "Enter"].includes(event.key)) { event.preventDefault(); start(); } }}
    onKeyUp={(event) => { if ([" ", "Enter"].includes(event.key)) { event.preventDefault(); cancel(); } }}
    onClick={(event) => { if (event.detail === 0 && !holding && window.confirm("Reset the simulation?")) onReset(); }}>
    <RotateCcw size={14} /> Hold to reset
  </button>;
}

export default function SimulationLab() {
  const [config, setConfig] = useState(DEFAULTS);
  const [run, setRun] = useState(EMPTY_RUN);
  const [status, setStatus] = useState("idle");
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState([]);
  const [prediction, setPrediction] = useState(null);
  const [probeStatus, setProbeStatus] = useState("idle");
  const probe = useRef(0);
  const elapsed = run.points.at(-1)?.second ?? 0;
  const completed = elapsed >= config.duration;
  const busy = status === "running" && !completed;
  const update = (key, value) => setConfig((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => {
      setRun((prev) => {
        const second = (prev.points.at(-1)?.second ?? 0) + 1;
        if (second > config.duration) return prev;
        const tick = simulationTick(second, config);
        return { points: [...prev.points, tick], total: prev.total + tick.total, flagged: prev.flagged + tick.flagged };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, config]);

  const reset = () => { setStatus("idle"); setRun(EMPTY_RUN); setPinned([]); };
  const start = () => { if (completed) reset(); setStatus("running"); };
  const events = run.points.filter((point) => point.flagged).reverse();
  const shown = events.filter((point) => point.label.toLowerCase().includes(query.trim().toLowerCase()));
  const points = run.points.slice(-24);
  const max = Math.max(1, ...points.map((point) => point.total));

  const score = async () => {
    const request = ++probe.current;
    setProbeStatus("pending");
    setPrediction(null);
    try {
      const samples = await fetchDemoSamples();
      const sample = samples.find(({ label }) => label === config.profile);
      if (!sample) throw Error("No representative fixture is available for this scenario.");
      const result = await postPredict(sample.features);
      if (request !== probe.current) return;
      setPrediction({ expected: sample.label, actual: result.prediction, confidence: result.confidence });
      setProbeStatus("done");
    } catch (error) {
      if (request !== probe.current) return;
      setPrediction({ error: error.message });
      setProbeStatus("error");
    }
  };

  return <div className="lab">
    <header className="lab-hero sc-panel" onPointerMove={(event) => {
      if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const tilt = Math.max(-3, Math.min(3, event.movementX * 0.13));
      event.currentTarget.style.setProperty("--lab-tilt", tilt + "deg");
    }} onPointerLeave={(event) => event.currentTarget.style.removeProperty("--lab-tilt")}>
      <div><p className="sc-eyebrow"><FlaskConical size={15} /> Simulation lab</p>
        <h1>Network scenario simulator</h1>
        <p>Run a controlled timeline of background traffic, malformed requests, and labeled attack bursts.</p></div>
      <span className="lab-chip">Synthetic events</span>
    </header>
    <div className="lab-grid">
      <section className="sc-panel lab-controls">
        <h2>Scenario settings</h2>
        <fieldset disabled={elapsed > 0 || busy}>
          <legend className="sr-only">Simulation configuration</legend>
          <label>Attack profile<select value={config.profile} onChange={(event) => { update("profile", event.target.value); probe.current++; setPrediction(null); setProbeStatus("idle"); }}>
            {Object.entries(SCENARIOS).map(([id, scenario]) => <option key={id} value={id}>{scenario.title}</option>)}
          </select></label>
          <label>Repeat interval<select value={config.interval} onChange={(event) => update("interval", Number(event.target.value))}>
            {[4, 8, 12, 20].map((value) => <option key={value} value={value}>{value} seconds</option>)}</select></label>
          <label>Background volume<select value={config.rate} onChange={(event) => update("rate", Number(event.target.value))}>
            {[12, 24, 48].map((value) => <option key={value} value={value}>{value} events / second</option>)}</select></label>
          <label>Run duration<select value={config.duration} onChange={(event) => update("duration", Number(event.target.value))}>
            {[30, 45, 60, 120].map((value) => <option key={value} value={value}>{value} seconds</option>)}</select></label>
        </fieldset>
        <div className="lab-actions">
          <button type="button" className="sc-button sc-primary lab-run" onClick={busy ? () => setStatus("paused") : start}>
            <span style={{ width: (elapsed / config.duration * 100) + "%" }} aria-hidden="true" />
            <Play size={14} />{busy ? "Pause" : completed ? "Run again" : elapsed ? "Resume" : "Start simulation"}
          </button>
          <HoldReset onReset={reset} />
        </div>
        <p className="lab-note">Events stay in the browser. No traffic is sent to a target.</p>
        <div className="lab-probe">
          <button type="button" className="sc-button" onClick={score} disabled={probeStatus === "pending"}>
            {probeStatus === "pending" ? "Scoring fixture…" : "Score representative fixture"}
          </button>
          <p aria-live="polite">{prediction?.error || (prediction ? `Fixture label: ${prediction.expected} · Model: ${prediction.actual} (${(prediction.confidence * 100).toFixed(1)}%)` : "Optional API check. The fixture score is separate from the simulation counters.")}</p>
        </div>
      </section>

      <section className="sc-panel lab-traffic">
        <div className="lab-panel-top"><div><p className="sc-eyebrow"><Activity size={14} /> Synthetic traffic</p><h2>Traffic activity</h2></div>
          <span className="lab-chip">{completed ? "Complete" : busy ? "Running" : elapsed ? "Paused" : "Ready"}</span></div>
        <div className="lab-stats">
          <div><span>Observed</span><strong>{run.total.toLocaleString()}</strong></div>
          <div><span>Labeled suspicious</span><strong>{run.flagged.toLocaleString()}</strong></div>
          <div><span>Elapsed</span><strong>{elapsed}<small> / {config.duration}s</small></strong></div>
        </div>
        <div className="lab-bars" role="img" aria-label={`Traffic activity for the last ${points.length} seconds`}>
          {points.length ? points.map((point) => <div key={point.second} className="lab-bar-slot"
            title={`Second ${point.second}: ${point.total} events, ${point.flagged} suspicious`}>
            <div className="lab-bar" style={{ height: Math.max(5, point.total / max * 100) + "%" }}>
              <i style={{ flex: point.flagged }} /><b style={{ flex: point.normal }} />
            </div></div>) : <div className="lab-awaiting">Start a run to populate the traffic chart.</div>}
        </div>
        <div className="lab-legend"><span><i /> Normal</span><span><i /> Scenario labels</span></div>
        <progress className="sr-only" aria-label="Simulation progress" max={config.duration} value={elapsed} />
      </section>
    </div>

    <section className="sc-panel lab-event-panel">
      <div className="lab-panel-top"><div><p className="sc-eyebrow"><ShieldAlert size={14} /> Event log</p><h2>Scenario events</h2></div>
        <label className="lab-search"><Search size={16} /><input aria-label="Search scenario events" placeholder="Search events" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      </div>
      {shown.length ? <ul className="lab-events">{shown.map((point) => <li key={point.second}>
        <time>+{point.second}s</time><strong>{point.label}</strong>
        <span>{point.flagged} events · {point.sources} simulated {point.sources === 1 ? "source" : "sources"}</span>
        <button type="button" aria-label={`Favorite event at ${point.second} seconds`} aria-pressed={pinned.includes(point)} className="lab-heart"
          onClick={() => setPinned((prev) => prev.includes(point) ? prev.filter((item) => item !== point) : [...prev, point])}><Heart size={18} /></button>
      </li>)}</ul> : <p className="lab-awaiting">{query ? "No events match your search." : "Scheduled events will appear here."}</p>}
    </section>
  </div>;
}
