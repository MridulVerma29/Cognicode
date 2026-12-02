import React, { useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import {
  ArrowLeft, Search, ZoomIn, ZoomOut, Maximize2, Network, BookOpen,
  CheckCircle2, Circle, LockKeyhole, Sparkles, X, ChevronRight,
  Route, Layers3, Target, Info
} from "lucide-react";

/*
 * Cognicode Concept Atlas
 * Uses the existing /api/concepts graph payload:
 *   { nodes: [{ id, label/name, description, level, ... }], edges: [{ from, to, relation }] }
 * Optional node fields such as mastery, completed, status and prerequisites are
 * displayed only when the API actually provides them.
 */

const levelMeta = [
  { id: 1, name: "Foundations", hint: "Build the mental models", color: "#60a5fa" },
  { id: 2, name: "Core Patterns", hint: "Learn reusable techniques", color: "#a78bfa" },
  { id: 3, name: "Problem Solving", hint: "Combine ideas with intent", color: "#34d399" },
  { id: 4, name: "Advanced", hint: "Master deeper structures", color: "#fbbf24" },
];

const labelOf = (node) => node?.label || node?.name || String(node?.id ?? "Concept");
const idOf = (value) => typeof value === "object" ? value?.id : value;

export default function ConceptsPage({ concepts = { nodes: [], edges: [] }, profile, theme = "dark", onBack }) {
  const svgRef = useRef(null);
  const graphRef = useRef(null);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [activeLevel, setActiveLevel] = useState("all");
  const [zoom, setZoom] = useState(1);
  const [showPrerequisites, setShowPrerequisites] = useState(true);

  const nodes = Array.isArray(concepts?.nodes) ? concepts.nodes : [];
  const edges = Array.isArray(concepts?.edges) ? concepts.edges : [];
  const selected = nodes.find(n => String(n.id) === String(selectedId));
  const filteredNodes = useMemo(() => nodes.filter(node => {
    const matchesQuery = `${labelOf(node)} ${node.description || ""} ${node.id}`.toLowerCase().includes(query.toLowerCase());
    const matchesLevel = activeLevel === "all" || Number(node.level || 1) === Number(activeLevel);
    return matchesQuery && matchesLevel;
  }), [nodes, query, activeLevel]);

  const positions = useMemo(() => {
    const width = 1120, height = 690;
    const centers = { 1: 135, 2: 410, 3: 690, 4: 970 };
    const buckets = new Map();
    nodes.forEach(n => {
      const level = Math.min(4, Math.max(1, Number(n.level) || 1));
      if (!buckets.has(level)) buckets.set(level, []);
      buckets.get(level).push(n);
    });
    const result = new Map();
    for (const [level, group] of buckets.entries()) {
      group.forEach((node, index) => {
        const count = group.length;
        const y = count === 1 ? height / 2 : 105 + index * (height - 210) / (count - 1);
        result.set(String(node.id), { ...node, x: centers[level], y, level });
      });
    }
    return result;
  }, [nodes]);

  const visibleIds = new Set(filteredNodes.map(n => String(n.id)));
  const visibleEdges = edges.filter(edge => {
    const from = String(idOf(edge.from)), to = String(idOf(edge.to));
    return visibleIds.has(from) && visibleIds.has(to) &&
      (showPrerequisites || edge.relation !== "prerequisite");
  });

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".atlas-node", { opacity: 0, scale: 0.65, transformOrigin: "center" },
        { opacity: 1, scale: 1, duration: 0.55, stagger: 0.035, ease: "back.out(1.5)" });
      gsap.fromTo(".atlas-edge", { strokeDashoffset: 500, opacity: 0 },
        { strokeDashoffset: 0, opacity: 0.58, duration: 0.85, stagger: 0.025, ease: "power2.out" });
    }, graphRef);
    return () => ctx.revert();
  }, [filteredNodes.length, visibleEdges.length]);

  const relatedIds = useMemo(() => {
    if (!selected) return new Set();
    const linked = new Set([String(selected.id)]);
    edges.forEach(edge => {
      const from = String(idOf(edge.from)), to = String(idOf(edge.to));
      if (from === String(selected.id)) linked.add(to);
      if (to === String(selected.id)) linked.add(from);
    });
    return linked;
  }, [selected, edges]);

  const profileConcepts = profile?.concepts || {};
  const getMastery = (node) => {
    const stats = profileConcepts[node.id] || profileConcepts[labelOf(node)] || {};
    const value = node.mastery ?? stats.mastery;
    return typeof value === "number" ? Math.max(0, Math.min(1, value > 1 ? value / 100 : value)) : null;
  };
  const isCompleted = (node) => node.completed === true || node.solved === true || node.status === "completed";
  const completedCount = nodes.filter(isCompleted).length;
  const masteryValues = nodes.map(getMastery).filter(v => v !== null);
  const averageMastery = masteryValues.length ? Math.round(masteryValues.reduce((a,b) => a+b, 0) / masteryValues.length * 100) : null;

  const fitGraph = () => { setZoom(1); setSelectedId(null); };
  const changeZoom = (delta) => setZoom(value => Math.min(1.45, Math.max(0.72, Number((value + delta).toFixed(2)))));

  return (
    <main className="concept-atlas-page" ref={graphRef}>
      <div className="atlas-topline">
        <button className="atlas-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Back to workspace</button>
        <span className="atlas-eyebrow"><Sparkles size={14} /> COGNICODE LEARNING INTELLIGENCE</span>
      </div>

      <section className="atlas-hero">
        <div className="atlas-hero-copy">
          <div className="atlas-overline"><span /> YOUR LEARNING MAP</div>
          <h1>Understand how <em>everything connects.</em></h1>
          <p>Explore the concepts behind programming, discover prerequisites, and build a learning path that grows with you.</p>
        </div>
        <div className="atlas-stats">
          <div className="atlas-stat"><span>CONCEPTS</span><strong>{nodes.length}</strong><small>in your knowledge map</small></div>
          <div className="atlas-stat"><span>CONNECTIONS</span><strong>{edges.length}</strong><small>between related ideas</small></div>
          <div className="atlas-stat"><span>COMPLETED</span><strong>{completedCount}<small> / {nodes.length}</small></strong><small>{averageMastery !== null ? `${averageMastery}% avg. mastery` : "Progress builds as you learn"}</small></div>
        </div>
      </section>

      <section className="atlas-workspace">
        <div className="atlas-main-column">
          <div className="atlas-toolbar">
            <div className="atlas-toolbar-title"><Network size={18} /><div><strong>Knowledge graph</strong><span>Follow the connections from fundamentals to advanced topics</span></div></div>
            <div className="atlas-tools">
              <label className="atlas-search"><Search size={15} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a concept..." /></label>
              <button type="button" title="Zoom out" onClick={() => changeZoom(-0.1)}><ZoomOut size={16} /></button>
              <span>{Math.round(zoom * 100)}%</span>
              <button type="button" title="Zoom in" onClick={() => changeZoom(0.1)}><ZoomIn size={16} /></button>
              <button type="button" title="Reset graph view" onClick={fitGraph}><Maximize2 size={15} /></button>
            </div>
          </div>

          <div className="atlas-filters">
            <button type="button" className={activeLevel === "all" ? "active" : ""} onClick={() => setActiveLevel("all")}>All levels <span>{nodes.length}</span></button>
            {levelMeta.map(level => {
              const count = nodes.filter(n => Number(n.level || 1) === level.id).length;
              return <button key={level.id} type="button" className={activeLevel === String(level.id) ? "active" : ""} onClick={() => setActiveLevel(String(level.id))}><i style={{ background: level.color }} />{level.name}<span>{count}</span></button>;
            })}
            <label className="atlas-prereq-toggle"><input type="checkbox" checked={showPrerequisites} onChange={e => setShowPrerequisites(e.target.checked)} /> Prerequisites</label>
          </div>

          <div className="atlas-graph-viewport">
            {nodes.length === 0 ? (
              <div className="atlas-empty"><Network size={30} /><h3>Your knowledge map is taking shape</h3><p>The concepts API has not returned any graph nodes yet. Once concepts are available, they will appear here.</p></div>
            ) : filteredNodes.length === 0 ? (
              <div className="atlas-empty"><Search size={28} /><h3>No matching concepts</h3><p>Try a different search or choose another learning level.</p></div>
            ) : (
              <svg ref={svgRef} className="atlas-svg" viewBox="0 0 1120 690" role="img" aria-label="Interactive programming knowledge graph">
                <defs>
                  <pattern id="atlas-grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M 36 0 L 0 0 0 36" fill="none" stroke="currentColor" strokeOpacity=".055" strokeWidth="1" /></pattern>
                  <filter id="atlas-glow"><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                  <linearGradient id="atlas-line" x1="0" x2="1"><stop offset="0%" stopColor="#64748b" /><stop offset="100%" stopColor="#8b5cf6" /></linearGradient>
                </defs>
                <rect width="1120" height="690" fill="url(#atlas-grid)" />
                <g transform={`translate(${560 - 560 * zoom} ${345 - 345 * zoom}) scale(${zoom})`}>
                  {levelMeta.map(level => <g key={level.id}>
                    <rect x={level.id * 0 + [30, 285, 565, 845][level.id - 1]} y="24" width="220" height="40" rx="12" fill={level.color} fillOpacity=".09" stroke={level.color} strokeOpacity=".25" />
                    <text x={[140,395,675,955][level.id - 1]} y="49" textAnchor="middle" fill={level.color} fontSize="12" fontWeight="700" letterSpacing="1.4">{level.name.toUpperCase()}</text>
                  </g>)}
                  {visibleEdges.map((edge, index) => {
                    const a = positions.get(String(idOf(edge.from))), b = positions.get(String(idOf(edge.to)));
                    if (!a || !b) return null;
                    const highlighted = selectedId && (relatedIds.has(String(a.id)) && relatedIds.has(String(b.id)));
                    return <g key={`${edge.from}-${edge.to}-${index}`}>
                      <path className="atlas-edge" d={`M ${a.x + 27} ${a.y} C ${a.x + 115} ${a.y}, ${b.x - 115} ${b.y}, ${b.x - 27} ${b.y}`} fill="none" stroke={edge.relation === "prerequisite" ? "#a78bfa" : "url(#atlas-line)"} strokeWidth={highlighted ? 2.8 : 1.7} strokeDasharray={edge.relation === "prerequisite" ? "7 6" : "500"} strokeDashoffset="500" opacity=".58" />
                    </g>;
                  })}
                  {filteredNodes.map(node => {
                    const p = positions.get(String(node.id));
                    if (!p) return null;
                    const active = String(selectedId) === String(node.id);
                    const connected = !selectedId || relatedIds.has(String(node.id));
                    const levelColor = levelMeta[p.level - 1].color;
                    const mastery = getMastery(node);
                    return <g key={node.id} className="atlas-node" role="button" tabIndex="0" aria-label={`View ${labelOf(node)}`} onClick={() => setSelectedId(node.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedId(node.id); } }} style={{ cursor: "pointer", opacity: connected ? 1 : .28 }}>
                      {active && <circle cx={p.x} cy={p.y} r="39" fill={levelColor} fillOpacity=".12" filter="url(#atlas-glow)" />}
                      <circle cx={p.x} cy={p.y} r={active ? 29 : 25} fill={isCompleted(node) ? "#123d35" : "#172338"} stroke={active ? "#fff" : levelColor} strokeWidth={active ? 3 : 1.8} />
                      {isCompleted(node) ? <path d={`M ${p.x-7} ${p.y} l 5 5 l 10 -12`} fill="none" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /> : mastery !== null ? <circle cx={p.x} cy={p.y} r="20" fill="none" stroke="#34d399" strokeWidth="3" strokeDasharray={`${mastery * 126} 126`} transform={`rotate(-90 ${p.x} ${p.y})`} /> : <circle cx={p.x} cy={p.y} r="3" fill={levelColor} />}
                      <text x={p.x} y={p.y + 45} textAnchor="middle" fill="currentColor" fontSize="13" fontWeight={active ? "700" : "550"}>{labelOf(node).length > 23 ? `${labelOf(node).slice(0, 21)}…` : labelOf(node)}</text>
                      {mastery !== null && <text x={p.x} y={p.y + 61} textAnchor="middle" fill="#94a3b8" fontSize="10">{Math.round(mastery * 100)}% mastery</text>}
                    </g>;
                  })}
                </g>
              </svg>
            )}
          </div>
          <div className="atlas-legend"><span><i className="legend-dot foundation" /> Foundations</span><span><i className="legend-dot core" /> Core patterns</span><span><i className="legend-dot advanced" /> Advanced topics</span><span><i className="legend-line" /> Prerequisite connection</span><span><CheckCircle2 size={13} /> Completed concept</span></div>
        </div>

        <aside className="atlas-detail-panel">
          {selected ? <>
            <div className="atlas-detail-top"><span className="atlas-detail-icon"><Layers3 size={18} /></span><button type="button" onClick={() => setSelectedId(null)} aria-label="Close concept details"><X size={16} /></button></div>
            <span className="atlas-detail-label">CONCEPT OVERVIEW</span>
            <h2>{labelOf(selected)}</h2>
            <p className="atlas-detail-description">{selected.description || "Explore this concept, understand its role in problem solving, and see how it connects to other ideas."}</p>
            <div className="atlas-detail-metrics">
              <div><span>LEARNING LEVEL</span><strong>{levelMeta[Math.min(4, Math.max(1, Number(selected.level) || 1)) - 1].name}</strong></div>
              <div><span>YOUR MASTERY</span><strong>{getMastery(selected) === null ? "Not measured" : `${Math.round(getMastery(selected) * 100)}%`}</strong></div>
              <div><span>STATUS</span><strong className={isCompleted(selected) ? "is-done" : ""}>{isCompleted(selected) ? "Completed" : "In progress"}</strong></div>
            </div>
            <div className="atlas-detail-section"><h3><Route size={15} /> Connected concepts</h3>
              {edges.filter(e => String(idOf(e.from)) === String(selected.id) || String(idOf(e.to)) === String(selected.id)).slice(0, 8).map((e, i) => {
                const otherId = String(idOf(e.from)) === String(selected.id) ? idOf(e.to) : idOf(e.from);
                const other = nodes.find(n => String(n.id) === String(otherId));
                return other ? <button type="button" className="atlas-connected-item" key={`${otherId}-${i}`} onClick={() => { setSelectedId(other.id); setActiveLevel("all"); setQuery(""); }}><span>{labelOf(other)}</span><small>{e.relation || "related"}</small><ChevronRight size={14} /></button> : null;
              })}
            </div>
            {selected.prerequisites?.length > 0 && <div className="atlas-detail-section"><h3><Target size={15} /> Prerequisites</h3><p>{selected.prerequisites.map(v => typeof v === "object" ? labelOf(v) : v).join(" · ")}</p></div>}
            <div className="atlas-detail-callout"><Info size={15} /><span>Follow prerequisite connections to understand what to learn before moving ahead.</span></div>
          </> : <>
            <div className="atlas-detail-top"><span className="atlas-detail-icon"><BookOpen size={18} /></span><span className="atlas-prompt-pill">SELECT A NODE</span></div>
            <span className="atlas-detail-label">YOUR NEXT DISCOVERY</span>
            <h2>Every concept is connected.</h2>
            <p className="atlas-detail-description">Choose any node on the map to explore its purpose, learning level, prerequisites, and nearby concepts.</p>
            <div className="atlas-detail-callout"><Sparkles size={15} /><span>Tip: start with Foundations, then follow the connected paths toward advanced topics.</span></div>
            <div className="atlas-level-mini-list">{levelMeta.map(level => <button key={level.id} type="button" onClick={() => setActiveLevel(String(level.id))}><i style={{background:level.color}}/><span><b>{level.name}</b><small>{level.hint}</small></span><ChevronRight size={14}/></button>)}</div>
          </>}
        </aside>
      </section>
      <footer className="atlas-footer"><span>COGNICODE CONCEPT ATLAS</span><span><Circle size={8} /> Select a node to reveal its connections</span></footer>
    </main>
  );
}
