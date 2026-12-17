import { useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Cpu, Diamond, FlaskConical, LayoutGrid, Menu, Network, ScanLine, Settings, SlidersHorizontal, X } from "lucide-react";
import { useTheme } from "../theme-context";
import { incidentTitle, levelOrder, replayMetrics, severity, timeUTC, useConsoleReplay } from "../useConsoleReplay";
import { FlowDetailDrawer } from "./explanation";
import "./security-console.css";

const NAV = [
  ["overview", "Overview", LayoutGrid], ["incidents", "Incidents", Diamond],
  ["live", "Traffic", Activity], ["simulation", "Simulator", FlaskConical], ["detect", "Analyze file", ScanLine],
  ["mlops", "Models", Cpu], ["sensors", "Sensors", Network], ["settings", "Settings", Settings],
];
const EMPTY_FILTER = { levels: [], status: "" };
const ranges = { 15: "Last 15 sec", 60: "Last 60 sec", 300: "Last 5 min" };

function CursorBackground() {
  const background = useRef(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const move = (event) => {
      if (media.matches || event.pointerType !== "mouse") return;
      const { clientX, clientY } = event;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        background.current?.style.setProperty("--cursor-x", clientX / window.innerWidth * 100 + "%");
        background.current?.style.setProperty("--cursor-y", clientY / window.innerHeight * 100 + "%");
        background.current?.style.setProperty("--parallax-x", (clientX / window.innerWidth - .5) * 64 + "px");
        background.current?.style.setProperty("--parallax-y", (clientY / window.innerHeight - .5) * 52 + "px");
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <div className="sc-atmosphere" ref={background} aria-hidden="true"><i /><b /></div>;
}

function Action({ children, icon: Icon, className = "", magnetic = false, ...props }) {
  const host = useRef(null);
  const handlePointer = (event) => {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = host.current;
    const { x, y, width, height } = node.getBoundingClientRect();
    const offset = (distance) => Math.max(-5, Math.min(5, distance * 0.12));
    node.style.setProperty("--pull-x", offset(event.clientX - x - width / 2) + "px");
    node.style.setProperty("--pull-y", offset(event.clientY - y - height / 2) + "px");
  };
  const reset = () => {
    host.current.style.removeProperty("--pull-x");
    host.current.style.removeProperty("--pull-y");
  };
  const button = <button type="button" className={`sc-button ${className}`} {...props}>
    {Icon && <Icon size={14} aria-hidden="true" />}{children}
  </button>;
  return magnetic ? <span ref={host} className="sc-magnet" onPointerMove={handlePointer} onPointerLeave={reset}>{button}</span> : button;
}

function FeedStatus({ status, model = false }) {
  const label = ({ connecting: "Connecting", live: "Replay live", complete: "Replay complete", error: "Feed offline" })[status];
  return <span className={`sc-pill sc-pill--${status}`}><i />{model ? (status === "live" ? "Model healthy" : "Model unavailable") : label}</span>;
}

function Badge({ level }) {
  return <span className={`sc-badge sc-${level.toLowerCase()}`}><i />{level}</span>;
}

function Heading({ title, description, action }) {
  return <header className="sc-panel-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</header>;
}

function Metric({ label, value, context }) {
  return <div className="sc-panel sc-metric"><p>{label}</p><strong>{value}</strong><small>{context}</small></div>;
}

function TrafficChart({ points, peak, seconds }) {
  const width = 680, height = 144;
  const path = (key) => points.map((point, i) => `${i ? "L" : "M"}${(i * width / Math.max(1, points.length - 1)).toFixed(2)},${(height - point[key] * height / peak).toFixed(2)}`).join(" ");
  const labels = [...new Set([0, .25, .5, .75, 1].map((f) => Math.round(f * (points.length - 1))))].filter((i) => points[i]);
  return <section className="sc-panel sc-traffic">
    <Heading title="Live network traffic" description="Replay throughput · flows per second" action={<span className="sc-tag">{seconds === 300 ? "5 MIN" : seconds + " SEC"}</span>} />
    <div className="sc-legend"><span><i />Observed</span><span><i />Flagged</span></div>
    <div className="sc-chart">
      <div className="sc-axis">{[peak, peak * .75, peak / 2, peak / 4, 0].map((v) => <span key={v}>{v}</span>)}</div>
      <div className="sc-plot">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Observed and flagged replay flows per second">
          {[0, .25, .5, .75, 1].map((i) => <path className="sc-gridline" key={i} d={`M0 ${i * height}H${width} M${i * width} 0V${height}`} />)}
          {points.length > 1 && <><path className="sc-observed" d={path("flows")} /><path className="sc-flagged" d={path("flagged")} /></>}
        </svg>
        {points.length < 2 && <span className="sc-chart-message">Waiting for traffic samples</span>}
      </div>
      <div className="sc-times">{labels.map((i) => <time key={i}>{timeUTC(points[i].at, true)}</time>)}</div>
    </div>
  </section>;
}

function DetectionTimeline({ incidents, go, open }) {
  return <section className="sc-panel sc-timeline">
    <Heading title="Detection timeline" description="Latest detections" action={<span className="sc-tag">UTC</span>} />
    <ul>{incidents.slice(0, 3).map((flow) => <li key={flow.id}>
      <button type="button" onClick={() => open(flow)}>
        <time>{timeUTC(flow.at, true)}</time><i className={`sc-dot sc-${severity(flow).toLowerCase()}`} />
        <span><strong>{incidentTitle(flow)}</strong><small>{severity(flow)} · Replay sensor</small></span>
      </button>
    </li>)}</ul>
    {!incidents.length && <p className="sc-muted sc-empty-timeline">Detections will appear here as the model flags replay traffic.</p>}
    <button type="button" className="sc-link" onClick={() => go("incidents")}>View all detections <ArrowUpRight size={13} /></button>
  </section>;
}

function IncidentTable({ rows, onOpen, statusOf }) {
  return <table className="sc-table">
    <thead><tr>{["Incident", "Severity", "Detection", "Source", "Confidence", "Status", "Last seen", ""].map((s) => <th key={s} scope="col">{s || <span className="sr-only">Details</span>}</th>)}</tr></thead>
    <tbody>{rows.map((flow) => <tr key={flow.id}>
      <td><button type="button" className="sc-link" onClick={() => onOpen(flow)}>{flow.id}</button></td>
      <td><Badge level={severity(flow)} /></td>
      <td><button type="button" className="sc-incident-title" onClick={() => onOpen(flow)}>{incidentTitle(flow)}</button><small className="sc-mobile-meta">{flow.id} · {timeUTC(flow.at, true)}</small></td>
      <td>{flow.src_ip}</td><td>{(flow.confidence * 100).toFixed(1)}%</td>
      <td>{statusOf(flow)}</td><td>{timeUTC(flow.at, true)}</td>
      <td><Action icon={ChevronRight} aria-label={`Details for ${flow.id}`} onClick={() => onOpen(flow)} className="sc-row-action" /></td>
    </tr>)}</tbody>
  </table>;
}

function Modal({ title, onClose, children, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} aria-label={title} className={`sc-dialog ${className}`}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    <div className="sc-dialog-inner">
      <Heading title={title} action={<Action icon={X} aria-label="Close dialog" onClick={onClose} />} />
      {children}
    </div>
  </dialog>;
}

function Filters({ value, apply, close }) {
  const [draft, setDraft] = useState(value);
  return <Modal title="Filter incidents" onClose={close}>
    <p className="sc-muted">Refine the current incident queue.</p>
    <fieldset><legend>Severity</legend><div className="sc-filter-levels">{levelOrder.map((level) =>
      <button key={level} type="button" aria-pressed={draft.levels.includes(level)}
        onClick={() => setDraft({ ...draft, levels: draft.levels.includes(level)
          ? draft.levels.filter((v) => v !== level) : [...draft.levels, level] })}>
        <Badge level={level} />
      </button>)}</div></fieldset>
    <label>Status<select aria-label="Incident status" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
      <option value="">Any status</option><option>Open</option><option>Investigating</option>
    </select></label>
    <label>Sensor<select defaultValue="all"><option value="all">All sensors</option></select></label>
    <div className="sc-dialog-actions"><Action onClick={() => setDraft(EMPTY_FILTER)}>Reset</Action>
      <Action className="sc-primary" onClick={() => apply(draft)}>Apply filters</Action></div>
  </Modal>;
}

export default function SecurityConsole({ tab, setTab, modelInfo, apiStatus, children }) {
  const [collapseOverride, setCollapseOverride] = useState(null);
  const [menu, setMenu] = useState(false);
  const [popup, setPopup] = useState(null);
  const [seconds, setSeconds] = useState(60);
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [selected, setSelected] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [reviewed, setReviewed] = useState(() => new Set());
  const { theme, toggle } = useTheme();
  const collapsed = collapseOverride ?? tab === "incidents";
  const replay = useConsoleReplay(tab === "overview" || tab === "incidents" || tab === "sensors");
  const rangeRef = useRef(null);
  useEffect(() => {
    if (popup !== "range") return;
    const closeOutside = (event) => { if (!rangeRef.current?.contains(event.target)) setPopup(null); };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setPopup(null);
        rangeRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [popup]);
  const metrics = replayMetrics(replay.batches, seconds);
  const filterCount = filter.levels.length + Number(Boolean(filter.status));
  const statusOf = (flow) => reviewed.has(flow.id) ? "Investigating" : "Open";
  const incidents = replay.incidents.filter((flow) => (!filter.levels.length || filter.levels.includes(severity(flow))) && (!filter.status || filter.status === statusOf(flow)));
  const ranked = [...incidents].sort((a, b) => levelOrder.indexOf(severity(a)) - levelOrder.indexOf(severity(b)));
  const active = ranked.find((row) => row.id === selected) || ranked[0];
  const overview = tab === "overview";
  const workbench = tab === "incidents";
  const go = (next) => {
    setTab(next);
    setMenu(false);
    setPopup(null);
    if (!["overview", "incidents", "sensors"].includes(next)) {
      setReviewed(new Set());
      setSelected(null);
    }
  };
  const open = (flow) => {
    setSelected(flow.id);
    setReviewed((prev) => new Set([...prev, flow.id]));
    setDrawer(flow);
  };
  const retry = () => { setReviewed(new Set()); setSelected(null); replay.retry(); };
  const filterAction = <Action icon={SlidersHorizontal} magnetic onClick={() => setPopup("filter")}>{filterCount ? `Filters (${filterCount})` : "Filters"}</Action>;
  const modelStatus = apiStatus === "connected" ? "live" : "error";
  const metricsStrip = <div className="sc-metrics">
    <Metric label="Flows / second" value={metrics.rate?.toFixed(1) ?? "—"} context={`${replay.total} scored this session`} />
    <Metric label="Open incidents" value={replay.incidents.filter((flow) => statusOf(flow) === "Open").length} context={`${replay.incidents.filter((flow) => severity(flow) === "Critical").length} critical · ${replay.incidents.filter((flow) => severity(flow) === "High").length} high`} />
    <Metric label="Inference latency · p95" value={metrics.latency == null ? "—" : `${metrics.latency.toFixed(1)} ms`} context="Per batch · includes SHAP" />
    <Metric label="Network monitoring" value={replay.status === "live" ? "1 / 1" : "—"} context="Replay source" />
  </div>;
  const ops = <section className="sc-panel sc-ops">
    <Heading title="System health" description="Network monitoring and inference" />
    <dl><div><dt>Replay source</dt><dd>{replay.status === "live" ? "Online" : replay.status === "error" ? "Unavailable" : replay.status === "complete" ? "Complete" : "Connecting"}</dd></div>
      <div><dt>Inference latency · p95</dt><dd>{metrics.latency == null ? "—" : `${metrics.latency.toFixed(1)} ms`}</dd></div>
      <div><dt>Deployed model</dt><dd>{modelInfo?.model_name || "—"}</dd></div></dl>
    <FeedStatus status={modelStatus} model />
  </section>;
  const timeline = <DetectionTimeline incidents={replay.incidents} go={go} open={open} />;
  const traffic = <TrafficChart {...metrics} seconds={seconds} />;
  const empty = <div className="sc-empty">
    {replay.status === "connecting" ? <><div className="sc-loading-rows" aria-hidden="true">{[0, 1, 2, 3, 4].map((index) => <div key={index}><i /><i /><i /></div>)}</div><p className="sr-only" role="status">Waiting for the replay feed…</p></>
      : replay.status === "error" && !replay.incidents.length ? <><strong>Detection feed unavailable</strong><p>{replay.detail}</p><Action onClick={retry}>Retry</Action></>
      : <><strong>{filterCount ? "No incidents match these filters" : "No detections yet"}</strong><p>{filterCount ? "Try changing the severity or status." : "Flagged flows will appear here."}</p>{filterCount > 0 && <Action onClick={() => setFilter(EMPTY_FILTER)}>Clear filters</Action>}</>}
  </div>;
  const queue = <section className="sc-panel sc-queue">
    <Heading title={overview ? "Incident investigation" : "Incident queue"} description={`${incidents.length} detections · sorted by severity`}
      action={overview ? <Action icon={LayoutGrid} onClick={() => go("incidents")}>All incidents</Action> : filterAction} />
    {ranked.length ? (overview ? <IncidentTable rows={ranked.slice(0, 5)} onOpen={open} statusOf={statusOf} /> :
      <ul className="sc-queue-list">{ranked.slice(0, 12).map((flow) => <li key={flow.id}>
        <button type="button" aria-pressed={flow.id === active?.id} onClick={() => setSelected(flow.id)}>
          <span><strong>{incidentTitle(flow)}</strong><small>{flow.id} · {flow.src_ip} · {timeUTC(flow.at, true)}</small></span>
          <Badge level={severity(flow)} /><span className="sc-queue-status">{statusOf(flow)}</span><ChevronRight size={14} />
        </button>
      </li>)}</ul>) : empty}
  </section>;

  const nav = (compact = false) => {
    const entries = compact ? NAV.filter(([id]) => ["overview", "incidents", "simulation"].includes(id)) : NAV;
    const index = entries.findIndex(([id]) => id === tab);
    return <nav aria-label={compact ? "Mobile primary" : "Primary"} className={`sc-nav ${compact ? "sc-nav-compact" : "sc-nav-glide"}`}
      style={{ "--nav-index": Math.max(0, index) }} data-selected={index >= 0}>
      {entries.map(([id, label, Icon]) =>
        <button key={id} type="button" title={label} aria-label={label} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
          <Icon size={16} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span>
        </button>)}
    </nav>;
  };

  return <div className={`sc-shell ${collapsed ? "sc-collapsed" : ""} ${menu ? "sc-menu-open" : ""}`}>
    <CursorBackground />
    <aside className="sc-sidebar">
      <div className="sc-sidebar-top"><div className="sc-brand"><span><Activity size={18} aria-hidden="true" /></span><strong>SentinelOps</strong></div>
        <p>Analyst workspace</p>{nav()}</div>
      <div className="sc-sidebar-bottom"><div className="sc-profile"><span>SOC</span><div>Analyst workspace<small>Local session</small></div></div>
        <Action icon={collapsed ? ChevronRight : ChevronLeft} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} className="sc-squash" onClick={() => { setCollapseOverride(!collapsed); setMenu(false); }}><span>{collapsed ? "Expand" : "Collapse"}</span></Action>
      </div>
    </aside>
    {menu && <button type="button" className="sc-menu-backdrop" aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <header className="sc-mobile-header"><div><Action icon={Menu} aria-label="Toggle navigation" aria-expanded={menu} onClick={() => setMenu(!menu)} /><strong>SentinelOps</strong></div><FeedStatus status={replay.status} /></header>
    <main className="sc-main">
      {(overview || workbench) ? <>
        <header className="sc-page-header sc-command-header"><div><p className="sc-eyebrow">Monitoring / {overview ? "Overview" : "Incidents"}</p>
          <h1>{overview ? "Security overview" : "Investigation workbench"}</h1>
          <p>{overview ? "Track detections, investigate incidents, and inspect model performance." : "Prioritize incoming alerts and inspect the evidence."}</p></div>
          <div className="sc-controls"><FeedStatus status={replay.status} /><div className="sc-range" ref={rangeRef}><Action icon={ChevronDown} aria-expanded={popup === "range"} onClick={(event) => {
            const trigger = event.currentTarget;
            const width = trigger.getBoundingClientRect().width;
            trigger.parentElement.style.setProperty("--menu-anchor", width / 2 + "px");
            setPopup(popup === "range" ? null : "range");
          }}>{ranges[seconds]}</Action>
            {popup === "range" && <div className="sc-range-menu">{Object.entries(ranges).map(([value, label]) => <button key={value} type="button" aria-pressed={seconds === Number(value)} onClick={() => { setSeconds(Number(value)); setPopup(null); }}>{label}</button>)}</div>}</div>
          {overview && <>{filterAction}<Action className="sc-primary" icon={FlaskConical} magnetic onClick={() => go("simulation")}>Simulator</Action></>}</div>
        </header>
        {replay.status === "error" && <div className="sc-feed-error" role="alert"><span>{replay.detail}</span><Action onClick={retry}>Retry feed</Action></div>}
        {overview ? <>{metricsStrip}<div className="sc-monitor-grid">{traffic}{timeline}{queue}</div><div className="sc-mobile-ops">{ops}</div></> :
          <div className="sc-workbench"><div>{queue}{traffic}{ops}</div><div>
            <section className="sc-panel sc-evidence">
              {active ? <>
                <div className="sc-evidence-heading"><span>{active.id}</span><Badge level={severity(active)} /></div>
                <Heading title={incidentTitle(active)} description="Model evidence from the selected replay flow." />
                <dl><div><dt>Status</dt><dd>{statusOf(active)}</dd></div><div><dt>Source</dt><dd>{active.src_ip}</dd></div>
                  <div><dt>Confidence</dt><dd>{(active.confidence * 100).toFixed(1)}%</dd></div></dl>
                <h3>Top model contributors</h3>
                {active.top_features?.map((feature) => <div key={feature.feature} className="sc-contribution">
                  <p>{feature.feature}</p>
                  <meter aria-label={feature.feature} value={Math.abs(feature.shap_value)}
                    max={Math.max(0.001, ...active.top_features.map((item) => Math.abs(item.shap_value)))} />
                </div>)}
                <Action icon={ArrowUpRight} onClick={() => open(active)}>Open incident</Action>
              </> : <Heading title="Incident evidence" description="Select a detection to inspect model evidence." />}
            </section>{timeline}
          </div></div>}
        <footer className="sc-footer"><div><FeedStatus status={modelStatus} model /><span>{modelInfo?.model_name || "Champion model"}</span></div>
          <span>Lab replay{replay.batches.length ? ` · refreshed ${timeUTC(replay.batches.at(-1).at, true)} UTC` : ""}</span></footer>
      </> : tab === "sensors" ? <><h1>Network monitoring</h1>{ops}{traffic}</>
        : tab === "settings" ? <><h1>Settings</h1><section className="sc-panel sc-settings"><Heading title="Appearance" description={`Current theme · ${theme}`} /><Action onClick={toggle}>Switch theme</Action></section></>
        : children}
    </main>
    <div className="sc-mobile-nav">{nav(true)}</div>
    {popup === "filter" && <Filters value={filter} close={() => setPopup(null)} apply={(value) => { setFilter(value); setPopup(null); }} />}
    {drawer && <Modal title="Incident details" className="sc-drawer-dialog" onClose={() => setDrawer(null)}>
      <FlowDetailDrawer flow={drawer} onClose={() => setDrawer(null)} eyebrow={drawer.id}
        meta={[{ label: "Source", value: drawer.src_ip }, { label: "Destination", value: `${drawer.dst_ip}:${drawer.dst_port}` }, { label: "Dataset label", value: drawer.actual || "Unavailable" }]} />
    </Modal>}
  </div>;
}
