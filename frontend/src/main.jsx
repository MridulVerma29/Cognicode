import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
// import React, { useEffect, useState } from "react";
import AuthPage from "./components/AuthPage";
import Editor from "@monaco-editor/react";
import KnowledgeGraph from "./KnowledgeGraph";
import {
  BrainCircuit, BookOpen, Code2, Search, Play, UploadCloud, RotateCcw,
  ChevronDown, CheckCircle2, XCircle, CircleHelp, FileText, Lightbulb,
  History, Network, PanelLeftClose, Maximize2, Copy, LoaderCircle, Moon, Sun,
  Target, TrendingUp, RefreshCw, AlertCircle, User, Settings, LogOut, Trophy,
  Bookmark, NotebookPen, Activity, CalendarDays, ChevronRight, X,
} from "lucide-react";
import "./styles.css";
import "./profile-menu.css";

const API = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("cognicode_token");

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof payload.detail === "string" ? payload.detail : `Request failed (${response.status})`;
    throw new Error(detail);
  }
  return payload;
}

function normalizeExamples(question) {
  if (!question?.example) return [];
  return Array.isArray(question.example) ? question.example : [question.example];
}

function UserAvatar({ photo, initials, className }) {
  return photo
    ? <img className={`${className} cc-avatar-photo`} src={photo} alt="Profile" />
    : <span className={className}>{initials}</span>;
}

function profilePhotoKey(user) {
  const identity = user?.id ?? user?.email ?? user?.username ?? "guest";
  return `cognicode-profile-photo:${identity}`;
}

function ProfilePage({ user, photo, profile, questions, loading, error, onRefresh, onBack }) {
  const summary = profile?.summary || {};
  const total = Number(summary.total_attempts || 0);
  const accepted = Number(summary.passed_attempts || 0);
  const attempted = Number(summary.questions_attempted || 0);
  const rate = total ? Math.round((Number(summary.success_rate || 0)) * 100) : 0;
  const recent = profile?.recent_attempts || [];
  const concepts = Object.entries(profile?.concepts || {});
  const displayName = user?.full_name || user?.name || user?.username || user?.email?.split('@')[0] || 'Cognicode learner';
  const initials = displayName.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || 'C';

  return (
    <main className="cc-profile-page">
      <div className="cc-profile-topbar">
        <button className="cc-back-button" type="button" onClick={onBack}>‹ <span>Back to workspace</span></button>
        <button className="cc-refresh-button" type="button" onClick={onRefresh} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh stats</button>
      </div>
      <div className="cc-profile-grid">
        <aside className="cc-profile-identity">
          <UserAvatar photo={photo} initials={initials} className="cc-avatar-large" />
          <h1>{displayName}</h1>
          <p className="cc-profile-handle">{user?.email || 'Cognicode member'}</p>
          <p className="cc-profile-bio">Building problem-solving skills, one submission at a time.</p>
          <div className="cc-profile-tags"><span>Problem Solver</span><span>Cognicode Learner</span></div>
          <div className="cc-identity-divider" />
          <div className="cc-identity-detail"><Activity size={16} /> Learning profile</div>
          <div className="cc-identity-detail"><CalendarDays size={16} /> Progress from saved submissions</div>
        </aside>

        <section className="cc-profile-main">
          <div className="cc-profile-stats-card">
            <div className="cc-profile-card-heading"><div><span className="cc-eyebrow">YOUR CODING JOURNEY</span><h2>Learning overview</h2></div><Trophy size={23} /></div>
            <div className="cc-profile-stat-grid">
              <div><span>Total submissions</span><strong>{total}</strong><small>Recorded attempts</small></div>
              <div><span>Problems attempted</span><strong>{attempted}</strong><small>Distinct problems</small></div>
              <div><span>Accepted</span><strong>{accepted}</strong><small>Successful attempts</small></div>
              <div><span>Success rate</span><strong>{rate}%</strong><small>Across recorded attempts</small></div>
            </div>
          </div>

          <div className="cc-profile-two-col">
            <section className="cc-profile-panel">
              <div className="cc-panel-heading"><div><span className="cc-eyebrow">BY DIFFICULTY</span><h3>Problem solving</h3></div><Target size={20} /></div>
              <div className="cc-solved-ring" style={{ '--cc-progress': `${rate}%` }}><div><strong>{accepted}</strong><span>Accepted</span></div></div>
              <p className="cc-profile-muted">Difficulty-wise counts will appear when the backend provides them.</p>
            </section>
            <section className="cc-profile-panel">
              <div className="cc-panel-heading"><div><span className="cc-eyebrow">SKILL DEVELOPMENT</span><h3>Concept mastery</h3></div><TrendingUp size={20} /></div>
              {concepts.length ? <div className="cc-profile-mastery">{concepts.sort((a, b) => (b[1].mastery || 0) - (a[1].mastery || 0)).slice(0, 5).map(([name, item]) => <div className="cc-mastery-row" key={name}><div><span>{name.replaceAll('_', ' ')}</span><b>{Math.round((item.mastery || 0) * 100)}%</b></div><div className="cc-mastery-bar"><span style={{ width: `${Math.max(0, Math.min(100, (item.mastery || 0) * 100))}%` }} /></div></div>)}</div> : <p className="cc-profile-muted">Submit solutions to start building your concept mastery profile.</p>}
            </section>
          </div>

          <section className="cc-profile-panel cc-submissions-panel">
            <div className="cc-panel-heading"><div><span className="cc-eyebrow">ACTIVITY</span><h3>Recent submissions</h3></div><History size={20} /></div>
            {loading && !profile ? <div className="cc-profile-empty">Loading your learning activity…</div> : error ? <div className="cc-profile-empty cc-profile-error">{error}</div> : recent.length ? <div className="cc-profile-submissions">{recent.slice(0, 10).map((attempt, index) => {
              const q = questions.find(item => item.id === attempt.question_id);
              return <div className="cc-submission-row" key={`${attempt.question_id}-${attempt.created_at}-${index}`}><span className={`cc-submission-status ${attempt.passed ? 'is-accepted' : 'is-failed'}`}>{attempt.passed ? '✓' : '×'}</span><div><strong>{q?.title || attempt.question_id}</strong><small>{attempt.created_at ? new Date(attempt.created_at).toLocaleString() : 'Date unavailable'}</small></div><span className={attempt.passed ? 'cc-accepted-text' : 'cc-failed-text'}>{attempt.passed ? 'Accepted' : 'Needs work'}</span></div>;
            })}</div> : <div className="cc-profile-empty"><Code2 size={22} /><strong>Your activity starts here</strong><span>Run and submit a solution to see your coding activity.</span></div>}
          </section>
        </section>
      </div>
    </main>
  );
}


function ProblemCatalog({ questions, onChoose, onBackToWorkspace }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("All topics");
  const [difficulty, setDifficulty] = useState("All difficulties");
  const [company, setCompany] = useState("All companies");
  const [sort, setSort] = useState("Default order");
  const [layout, setLayout] = useState("list");
  const [expanded, setExpanded] = useState({ Basic: true, Easy: true, Medium: true, Hard: true });
  const [visibleCounts, setVisibleCounts] = useState({ Basic: 3, Easy: 5, Medium: 5, Hard: 5 });
  const [bookmarks, setBookmarks] = useState(() => {
    try { return JSON.parse(localStorage.getItem("cognicode-bookmarks") || "[]"); } catch { return []; }
  });
  const getTags = q => (Array.isArray(q.concepts) ? q.concepts : Array.isArray(q.tags) ? q.tags : []).map(t => typeof t === "string" ? t.replaceAll("_", " ") : t?.name || "").filter(Boolean);
  const getCompanies = q => Array.isArray(q.companies) ? q.companies : q.company ? [q.company] : [];
  const topics = ["All topics", ...new Set(questions.flatMap(getTags))].sort((a, b) => a === "All topics" ? -1 : a.localeCompare(b));
  const companies = ["All companies", ...new Set(questions.flatMap(getCompanies))].sort((a, b) => a === "All companies" ? -1 : a.localeCompare(b));
  const matches = questions.filter(q => {
    const haystack = [q.title, q.id, q.difficulty, ...getTags(q), ...getCompanies(q)].join(" ").toLowerCase();
    const level = String(q.difficulty || "Basic").toLowerCase();
    return haystack.includes(query.toLowerCase()) && (topic === "All topics" || getTags(q).some(t => t.toLowerCase() === topic.toLowerCase())) && (difficulty === "All difficulties" || level === difficulty.toLowerCase()) && (company === "All companies" || getCompanies(q).includes(company));
  });
  const grouped = { Basic: [], Easy: [], Medium: [], Hard: [] };
  matches.forEach(q => {
    const level = String(q.difficulty || "Basic").toLowerCase();
    const key = level.includes("easy") ? "Easy" : level.includes("medium") ? "Medium" : level.includes("hard") ? "Hard" : "Basic";
    grouped[key].push(q);
  });
  if (sort !== "Default order") Object.values(grouped).forEach(items => items.sort((a, b) => sort === "A–Z" ? String(a.title).localeCompare(String(b.title)) : sort === "Z–A" ? String(b.title).localeCompare(String(a.title)) : sort === "Most submissions" ? (Number(b.submissions) || 0) - (Number(a.submissions) || 0) : String(a.title).localeCompare(String(b.title))));
  const toggleBookmark = id => setBookmarks(current => {
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    try { localStorage.setItem("cognicode-bookmarks", JSON.stringify(next)); } catch { }
    return next;
  });
  const clearFilters = () => { setQuery(""); setTopic("All topics"); setDifficulty("All difficulties"); setCompany("All companies"); setSort("Default order"); };
  const totalFiltered = matches.length;
  return <main className="cc-catalog-page">
    <section className="cc-catalog-toolbar-card">
      <div className="cc-catalog-title-row"><div><span className="cc-catalog-eyebrow">PRACTICE ARENA</span><h1>All Problems</h1><p>Find your next challenge and keep building your problem-solving skills.</p></div><div className="cc-view-toggle"><button type="button" className={layout === "grid" ? "active" : ""} onClick={() => setLayout("grid")} aria-label="Grid view">▦</button><button type="button" className={layout === "list" ? "active" : ""} onClick={() => setLayout("list")} aria-label="List view">☷</button></div></div>
      <div className="cc-catalog-filters">
        <label className="cc-catalog-search"><span>⌕</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search problems…" /></label>
        <label className="cc-filter-select"><span>◆</span><select value={topic} onChange={e => setTopic(e.target.value)}>{topics.map(t => <option key={t}>{t}</option>)}</select></label>
        <label className="cc-filter-select"><span>▥</span><select value={difficulty} onChange={e => setDifficulty(e.target.value)}><option>All difficulties</option><option>Basic</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
        <label className="cc-filter-select"><span>▦</span><select value={company} onChange={e => setCompany(e.target.value)}>{companies.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="cc-filter-select cc-sort-select"><span>↕</span><select value={sort} onChange={e => setSort(e.target.value)}><option>Default order</option><option>A–Z</option><option>Z–A</option><option>Most submissions</option></select></label>
      </div>
      <div className="cc-catalog-filter-footer"><span>{bookmarks.length ? `${bookmarks.length} saved` : "Browse the question bank"}</span><button type="button" onClick={clearFilters}>Clear all filters ×</button></div>
    </section>
    <div className="cc-catalog-table-head"><span>STATUS</span><span>PROBLEM</span><span>COMPANIES</span><span>SUBMISSIONS</span><span>ACCURACY</span><span></span></div>
    {Object.entries(grouped).map(([group, items]) => <section className="cc-catalog-group" key={group}>
      <button type="button" className="cc-catalog-group-heading" onClick={() => setExpanded(v => ({ ...v, [group]: !v[group] }))}><span className={`cc-group-chevron ${expanded[group] ? "open" : ""}`}>›</span><strong>{group}</strong><span className="cc-group-count">{items.length} Problems</span></button>
      {expanded[group] && <>
        <div className={layout === "grid" ? "cc-problem-grid" : "cc-problem-rows"}>
          {items.slice(0, visibleCounts[group] || 5).map((q, index) => {
            const tags = getTags(q); const companiesForQ = getCompanies(q);
            const submissions = q.submissions ?? q.submission_count ?? q.total_submissions;
            const accuracy = q.accuracy ?? q.acceptance_rate;
            return <article className="cc-catalog-problem" key={q.id}>
              <button type="button" className={`cc-problem-status ${q.solved || q.is_solved ? "solved" : ""}`} onClick={() => onChoose(q.id)} aria-label={`Open ${q.title}`}>{q.solved || q.is_solved ? "✓" : ""}</button>
              <button type="button" className="cc-problem-name" onClick={() => onChoose(q.id)}><strong>{q.title}</strong><small>{tags.slice(0, 3).join(" · ")}</small></button>
              <span className="cc-problem-companies" title={companiesForQ.join(", ")}>{companiesForQ.length ? companiesForQ.slice(0, 2).join(", ") : "—"}</span>
              <span className="cc-problem-submissions">{submissions != null ? Number(submissions).toLocaleString() : "—"}</span>
              <span className="cc-problem-accuracy">{accuracy != null ? `${Number(accuracy) <= 1 ? (Number(accuracy) * 100).toFixed(2) : Number(accuracy).toFixed(2)}%` : "—"}</span>
              <button type="button" className={`cc-bookmark-button ${bookmarks.includes(q.id) ? "saved" : ""}`} onClick={() => toggleBookmark(q.id)} aria-label={bookmarks.includes(q.id) ? "Remove bookmark" : "Bookmark problem"}>{bookmarks.includes(q.id) ? "◆" : "♧"}</button>
            </article>;
          })}
        </div>
        {items.length > (visibleCounts[group] || 5) && <button className="cc-load-more" type="button" onClick={() => setVisibleCounts(v => ({ ...v, [group]: (v[group] || 5) + 5 }))}>Load More <span>→</span></button>}
      </>}
    </section>)}
    {!totalFiltered && <div className="cc-catalog-empty"><strong>No problems found</strong><p>Try changing your search or filters.</p><button type="button" onClick={clearFilters}>Clear filters</button></div>}
    <div className="cc-catalog-bottom"><span>Showing {totalFiltered} of {questions.length} problems</span><button type="button" onClick={onBackToWorkspace}>Open current workspace →</button></div>
  </main>;
}


function CognicodeHome({ theme, onAuth, questionCount = 0 }) {
  const [openFaq, setOpenFaq] = useState(0);
  const faqs = [
    ["What is Cognicode?", "Cognicode is a programming learning platform that brings coding practice, concept exploration, progress tracking and AI-powered guidance together."],
    ["Can beginners use Cognicode?", "Yes. Start with fundamentals and build up through progressively challenging programming problems."],
    ["How does the AI Tutor help?", "The AI Tutor is designed to explain concepts, guide your reasoning and help you understand mistakes instead of simply giving away answers."],
    ["Can I track my learning progress?", "Your recorded attempts and concept activity help you review your progress as you practice."],
  ];
  return (
    <div className={`cc-home-shell ${theme === "light" ? "cc-home-light" : "cc-home-dark"}`}>
      <header className="cc-home-nav">
        <a className="cc-home-brand" href="#cc-home-top"><span><BrainCircuit size={25} /></span> Cognicode</a>
        <nav><a href="#cc-learning">Learning paths</a><a href="#cc-practice">Practice</a><a href="#cc-ai">AI Tutor</a><a href="#cc-faq">FAQ</a></nav>
        <div className="cc-home-nav-actions"><button className="cc-home-login" onClick={() => onAuth("login")}>Log in</button><button className="cc-home-signup" onClick={() => onAuth("signup")}>Get started <ChevronRight size={16} /></button></div>
      </header>
      <main id="cc-home-top">
        <section className="cc-home-hero">
          <div className="cc-home-hero-copy">
            <span className="cc-home-kicker"><span className="cc-live-dot" /> AI-POWERED PROGRAMMING LEARNING</span>
            <h1>Don't just learn to code.<br /><em>Learn to think like a developer.</em></h1>
            <p>Build strong programming fundamentals, solve meaningful problems and improve with guidance that adapts to your learning journey.</p>
            <div className="cc-home-hero-actions"><button className="cc-home-primary" onClick={() => onAuth("signup")}>Start learning <ChevronRight size={18} /></button><a className="cc-home-secondary" href="#cc-practice">Explore the platform <Code2 size={17} /></a></div>
            <div className="cc-home-trust"><div className="cc-home-avatar-stack"><span> C </span><span> A </span><span> D </span></div><span>Learn concepts. Practice consistently. Grow with every submission.</span></div>
          </div>
          <div className="cc-home-preview-wrap" aria-label="Cognicode coding workspace preview">
            <div className="cc-home-glow" />
            <div className="cc-home-editor-preview">
              <div className="cc-preview-top"><div className="cc-preview-dots"><i /><i /><i /></div><span>cognicode / practice</span><b>● Connected</b></div>
              <div className="cc-preview-body"><aside><span>⌂</span><span>▤</span><span>⌘</span><span>◷</span></aside><div className="cc-preview-problem"><small>PROBLEM OF THE DAY</small><h3>Binary Search</h3><span className="cc-preview-medium">Medium</span><p>Find the target in a sorted array and return its index.</p><div className="cc-preview-example"><b>Example</b><code>nums = [1, 3, 5, 7, 9]</code><code>target = 7</code><code className="cc-preview-output">Output: 3</code></div></div><div className="cc-preview-code"><div className="cc-preview-code-head"><span>solution.cpp</span><span>C++17</span></div><pre><span className="cc-code-purple">int</span> search(vector&lt;int&gt;&amp; nums, int target) {'{'}{`\n`}{'  '}<span className="cc-code-purple">int</span> left = 0, right = nums.size()-1;{`\n`}{'  '}<span className="cc-code-purple">while</span> (left &lt;= right) {'{'}{`\n`}{'    '}<span className="cc-code-purple">int</span> mid = left + (right-left)/2;{`\n`}{'    '}<span className="cc-code-green">// Find the target</span>{`\n`}{'  }'}{`\n`}{'  '}<span className="cc-code-purple">return</span> -1;{`\n`}{'}'}</pre><div className="cc-preview-run"><span>Test Result</span><b>▶ Run code</b></div></div></div>
              <div className="cc-preview-bottom"><span><i /> AI Tutor ready</span><span>Build · Run · Improve</span></div>
            </div>
            <div className="cc-home-float-card"><BrainCircuit size={18} /><span><b>AI-powered feedback</b><small>Understand the why, not just the answer</small></span></div>
          </div>
        </section>
        <section className="cc-home-proof"><div><strong>{questionCount || "Your"}</strong><span>{questionCount ? "practice problems available" : "learning journey starts here"}</span></div><div><strong>AI Tutor</strong><span>Guidance when you need it</span></div><div><strong>One workspace</strong><span>Learn, practice and track progress</span></div></section>
        <section className="cc-home-section" id="cc-learning"><div className="cc-home-section-heading"><span className="cc-home-kicker">YOUR LEARNING PATH</span><h2>Everything you need to become a <em>better problem solver.</em></h2><p>Move from understanding the basics to confidently solving programming challenges.</p></div><div className="cc-home-feature-grid"><article className="cc-home-feature cc-feature-blue"><span className="cc-feature-icon"><BookOpen /></span><small>01 / LEARN</small><h3>Understand concepts</h3><p>Explore programming concepts and build the foundations behind the code you write.</p><a href="#cc-practice" onClick={() => { }}>Explore concepts <ChevronRight size={15} /></a></article><article className="cc-home-feature cc-feature-violet"><span className="cc-feature-icon"><Code2 /></span><small>02 / PRACTICE</small><h3>Solve real problems</h3><p>Apply what you learn in a focused coding workspace with test cases and submissions.</p><a href="#cc-practice">Explore practice <ChevronRight size={15} /></a></article><article className="cc-home-feature cc-feature-green" id="cc-ai"><span className="cc-feature-icon"><BrainCircuit /></span><small>03 / IMPROVE</small><h3>Learn with AI Tutor</h3><p>Get explanations, hints and feedback that help you reason through difficult ideas.</p><a href="#cc-faq">Meet your AI Tutor <ChevronRight size={15} /></a></article></div></section>
        <section className="cc-home-practice" id="cc-practice"><div><span className="cc-home-kicker">BUILT FOR THE WAY DEVELOPERS LEARN</span><h2>A real coding workspace.<br /><em>Not just another course page.</em></h2><p>Read a problem, write code, run test cases and review feedback — all without leaving Cognicode.</p><button className="cc-home-primary" onClick={() => onAuth("signup")}>Enter the practice arena <ChevronRight size={18} /></button></div><div className="cc-home-practice-list"><div><span>01</span><div><b>Problem workspace</b><small>Clear descriptions, examples and constraints</small></div><CheckCircle2 /></div><div><span>02</span><div><b>Code and execute</b><small>Write, run and test your solutions</small></div><CheckCircle2 /></div><div><span>03</span><div><b>Review and improve</b><small>Use feedback to strengthen your approach</small></div><CheckCircle2 /></div></div></section>
        <section className="cc-home-faq" id="cc-faq"><div className="cc-home-section-heading"><span className="cc-home-kicker">QUESTIONS?</span><h2>Frequently asked <em>questions.</em></h2></div><div className="cc-home-faq-list">{faqs.map(([q, a], i) => <div className={`cc-home-faq-item ${openFaq === i ? "open" : ""}`} key={q}><button onClick={() => setOpenFaq(openFaq === i ? -1 : i)}>{q}<ChevronDown size={18} /></button>{openFaq === i && <p>{a}</p>}</div>)}</div></section>
      </main>
      <footer className="cc-home-footer"><a className="cc-home-brand" href="#cc-home-top"><span><BrainCircuit size={23} /></span> Cognicode</a><p>Learn Smarter. Code Better.</p><span>© {new Date().getFullYear()} Cognicode</span></footer>
    </div>
  );
}

function LearnerDashboard({ user, profile, questions, onNavigate, onOpenProblem, onOpenProgress }) {
  const name = user?.full_name || user?.name || user?.username || user?.email?.split("@")[0] || "Learner";
  const summary = profile?.summary || {};
  const recent = profile?.recent_attempts || [];
  const lastAttempt = recent[0];
  const lastQuestion = lastAttempt ? questions.find(q => q.id === lastAttempt.question_id) : null;
  const solved = Number(summary.solved_questions ?? summary.unique_solved ?? summary.questions_solved ?? 0);
  const attempted = Number(summary.questions_attempted || 0);
  const submissions = Number(summary.total_attempts || 0);
  const successRate = submissions ? Math.round(Number(summary.success_rate || 0) * 100) : 0;

  return (
    <main className="cc-dashboard">
      <style>{`
        .cc-dashboard{max-width:1320px;margin:0 auto;padding:34px 30px 52px;color:var(--text-primary,#e8edf7)}
        .cc-dash-hero{position:relative;overflow:hidden;border:1px solid var(--border-color,#303b4d);border-radius:22px;padding:34px;background:linear-gradient(115deg,rgba(37,99,235,.20),rgba(99,102,241,.10) 55%,rgba(16,185,129,.08));}
        .cc-dash-hero:after{content:"";position:absolute;width:260px;height:260px;border-radius:50%;right:5%;top:-145px;background:rgba(59,130,246,.15);filter:blur(8px)}
        .cc-dash-kicker{font-size:11px;font-weight:800;letter-spacing:1.6px;color:#60a5fa}.cc-dash-hero h1{font-size:clamp(27px,4vw,39px);margin:12px 0 8px;letter-spacing:-1px}.cc-dash-hero p{color:var(--text-secondary,#a7b2c4);max-width:650px;line-height:1.65;margin:0}.cc-dash-actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:24px}.cc-dash-btn{border:1px solid var(--border-color,#39465a);border-radius:10px;padding:11px 16px;font-weight:700;cursor:pointer;background:rgba(15,23,42,.35);color:inherit}.cc-dash-btn.primary{background:#2563eb;border-color:#2563eb;color:white}.cc-dash-section{margin-top:28px}.cc-dash-section-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:14px}.cc-dash-section h2{font-size:18px;margin:0}.cc-dash-muted{color:var(--text-secondary,#94a3b8);font-size:13px;margin:5px 0 0}.cc-dash-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.cc-dash-stat,.cc-dash-card{border:1px solid var(--border-color,#303b4d);border-radius:15px;background:var(--panel-bg,rgba(30,41,59,.55));padding:19px}.cc-dash-stat span{display:block;color:var(--text-secondary,#9aa8bc);font-size:12px}.cc-dash-stat strong{display:block;font-size:27px;margin:8px 0 3px}.cc-dash-stat small{color:var(--text-secondary,#8492a7)}.cc-dash-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.cc-dash-card{min-height:155px;display:flex;flex-direction:column;align-items:flex-start;text-align:left;color:inherit;cursor:pointer;transition:transform .18s,border-color .18s}.cc-dash-card:hover{transform:translateY(-3px);border-color:#4b83e8}.cc-dash-card-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:11px;background:rgba(59,130,246,.14);color:#60a5fa;margin-bottom:15px}.cc-dash-card strong{font-size:15px}.cc-dash-card small{font-size:12px;line-height:1.5;color:var(--text-secondary,#9aa8bc);margin-top:6px}.cc-dash-continue{display:flex;align-items:center;justify-content:space-between;gap:18px}.cc-dash-continue button{white-space:nowrap}.cc-dash-empty{color:var(--text-secondary,#9aa8bc);font-size:13px;margin-top:8px}
        @media(max-width:900px){.cc-dash-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.cc-dash-grid{grid-template-columns:1fr 1fr}}
        @media(max-width:600px){.cc-dashboard{padding:20px 14px 36px}.cc-dash-hero{padding:24px 19px}.cc-dash-stats,.cc-dash-grid{grid-template-columns:1fr}.cc-dash-continue{align-items:flex-start;flex-direction:column}}
      `}</style>
      <section className="cc-dash-hero">
        <span className="cc-dash-kicker">YOUR LEARNING SPACE</span>
        <h1>Welcome{ name ? `, ${name}` : "" } </h1>
        <p>Your coding journey starts here. Explore problems, strengthen programming concepts and use Cognicode's AI Tutor to understand your mistakes and improve with every attempt.</p>
        <div className="cc-dash-actions">
          <button className="cc-dash-btn primary" onClick={() => onNavigate("problems")}>Explore problems <span aria-hidden="true">→</span></button>
          <button className="cc-dash-btn" onClick={() => onNavigate("workspace")}>Open coding workspace</button>
        </div>
      </section>

      <section className="cc-dash-section">
        <div className="cc-dash-section-head"><div><h2>Your learning overview</h2><p className="cc-dash-muted">A snapshot of your activity on Cognicode.</p></div><button className="cc-dash-btn" onClick={onOpenProgress}>View progress →</button></div>
        <div className="cc-dash-stats">
          <div className="cc-dash-stat"><span>Problems attempted</span><strong>{attempted}</strong><small>Distinct problems</small></div>
          <div className="cc-dash-stat"><span>Accepted submissions</span><strong>{Number(summary.passed_attempts || 0)}</strong><small>Successful attempts</small></div>
          <div className="cc-dash-stat"><span>Success rate</span><strong>{successRate}%</strong><small>Across recorded attempts</small></div>
          <div className="cc-dash-stat"><span>Total submissions</span><strong>{submissions}</strong><small>{solved ? `${solved} solved problems` : "Keep practicing to build your record"}</small></div>
        </div>
      </section>

      <section className="cc-dash-section">
        <div className="cc-dash-section-head"><div><h2>Pick up where you left off</h2><p className="cc-dash-muted">Continue practicing or explore another part of your learning workspace.</p></div></div>
        <div className="cc-dash-card cc-dash-continue">
          <div><strong>{lastQuestion?.title || "Ready for your first challenge?"}</strong><p className="cc-dash-muted">{lastAttempt ? `Your most recent activity · ${lastAttempt.passed ? "Accepted" : "Needs another attempt"}` : "Choose a problem and start building your problem-solving skills."}</p></div>
          <button className="cc-dash-btn primary" onClick={() => lastQuestion ? onOpenProblem(lastQuestion.id) : onNavigate("problems")}>{lastQuestion ? "Continue problem →" : "Find a problem →"}</button>
        </div>
      </section>

      <section className="cc-dash-section">
        <div className="cc-dash-section-head"><div><h2>Explore Cognicode</h2><p className="cc-dash-muted">Everything you need to learn, practice and improve.</p></div></div>
        <div className="cc-dash-grid">
          <button className="cc-dash-card" onClick={() => onNavigate("problems")}><span className="cc-dash-card-icon"><BookOpen size={20}/></span><strong>Practice problems</strong><small>Browse coding challenges by topic and difficulty.</small></button>
          <button className="cc-dash-card" onClick={() => { onNavigate("concepts"); }}><span className="cc-dash-card-icon"><Network size={20}/></span><strong>Concept explorer</strong><small>Explore connected programming concepts and their relationships.</small></button>
          <button className="cc-dash-card" onClick={() => { onNavigate("tutor"); }}><span className="cc-dash-card-icon"><BrainCircuit size={20}/></span><strong>AI Tutor</strong><small>Get progressive hints and feedback to guide your reasoning.</small></button>
        </div>
      </section>
    </main>
  );
}


function App() {
  const [showAuth, setShowAuth] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState(null);
  const photoInputRef = useRef(null);
  const [activePage, setActivePage] = useState("dashboard");
  const [authChecking, setAuthChecking] = useState(true);
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem("cognicode_token");

      if (!token) {
        setShowAuth(false);
        setAuthChecking(false);
        return;
      }

      try {
        const response = await fetch(`${API}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error("Session expired");
        }

        const user = await response.json();
        setCurrentUser(user);
        setShowAuth(false);
      } catch (error) {
        localStorage.removeItem("cognicode_token");
        localStorage.removeItem("cognicode_user");
        setCurrentUser(null);
        setShowAuth(false);
      } finally {
        setAuthChecking(false);
      }
    };

    verifySession();
  }, []);

  useEffect(() => {
    if (!currentUser) { setProfilePhoto(null); return; }
    try { setProfilePhoto(localStorage.getItem(profilePhotoKey(currentUser))); }
    catch { setProfilePhoto(null); }
  }, [currentUser]);

  async function handleProfilePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > 10 * 1024 * 1024) {
      window.alert("Please choose an image smaller than 10 MB.");
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = dataUrl;
      });
      const scale = Math.min(1, 480 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL("image/jpeg", 0.82);
      localStorage.setItem(profilePhotoKey(currentUser), compressed);
      setProfilePhoto(compressed);
    } catch {
      window.alert("Could not save this photo. Please try another image.");
    }
  }

  function removeProfilePhoto() {
    try { localStorage.removeItem(profilePhotoKey(currentUser)); } catch { /* storage may be unavailable */ }
    setProfilePhoto(null);
  }

  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("cognicode-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  useEffect(() => {
    try { localStorage.setItem("cognicode-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  const [questions, setQuestions] = useState([]);
  const [selectedId, setSelectedId] = useState("binary-001");
  const [question, setQuestion] = useState(null);
  const [concepts, setConcepts] = useState({ nodes: [], edges: [] });
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [hint, setHint] = useState(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState("");
  const [recommendation, setRecommendation] = useState(null);
  const [learnerProfile, setLearnerProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [apiStatus, setApiStatus] = useState("checking");
  const [loading, setLoading] = useState(false);
  const [execution, setExecution] = useState(null);
  // Invalidates hint responses that belong to an older run or question.
  const hintRequestId = useRef(0);
  const [leftTab, setLeftTab] = useState("Description");
  const [resultTab, setResultTab] = useState("Test Result");
  const [search, setSearch] = useState("");
  const [showProblemPicker, setShowProblemPicker] = useState(false);
  const [problemWidth, setProblemWidth] = useState(43);
  const [isResizing, setIsResizing] = useState(false);
  const workspaceRef = useRef(null);

  function handleSplitterPointerDown(event) {
    if (window.innerWidth <= 760) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizing(true);
  }

  function handleSplitterPointerMove(event) {
    if (!isResizing || !workspaceRef.current) return;
    const bounds = workspaceRef.current.getBoundingClientRect();
    if (!bounds.width) return;
    const nextWidth = ((event.clientX - bounds.left) / bounds.width) * 100;
    setProblemWidth(Math.min(65, Math.max(25, nextWidth)));
  }

  function handleSplitterPointerUp(event) {
    setIsResizing(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function loadLearnerProfile() {
    setProfileLoading(true);
    setProfileError("");
    try {
      const profile = await apiRequest("/api/learners/me/profile");
      setLearnerProfile(profile);
      return profile;
    } catch (error) {
      setProfileError(error.message || "Could not load learner profile.");
      return null;
    } finally {
      setProfileLoading(false);
    }
  }

  useEffect(() => {
    const history = learnerProfile?.question_history || {};
    const solvedIds = new Set(
      Array.isArray(learnerProfile?.solved_question_ids)
        ? learnerProfile.solved_question_ids.map(String)
        : Object.entries(history)
            .filter(([, stats]) => Number(stats?.passed || 0) > 0)
            .map(([id]) => String(id))
    );
    if (solvedIds.size) {
      setQuestions(current =>
        current.map(item => ({ ...item, solved: solvedIds.has(String(item.id)) }))
      );
    } else if (learnerProfile) {
      setQuestions(current => current.map(item => ({ ...item, solved: false })));
    }
  }, [learnerProfile]);

  function openProgress() {
    setLeftTab("Progress");
    loadLearnerProfile();
  }

  useEffect(() => {
    if (currentUser && activePage === "dashboard") loadLearnerProfile();
  }, [currentUser, activePage]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/questions"),
      apiRequest("/api/concepts"),
      apiRequest(`/api/questions/${selectedId}`),
    ]).then(([qs, graph, q]) => {
      if (!active) return;
      setQuestions(Array.isArray(qs) ? qs : []);
      setConcepts(graph || { nodes: [], edges: [] });
      setQuestion(q);
      setCode(q.starter_code || "");
      setApiStatus("connected");
    }).catch(() => { if (active) setApiStatus("offline"); });
    return () => { active = false; };
  }, []);

  async function chooseQuestion(id) {
    hintRequestId.current += 1;
    setHintLoading(false);
    setSelectedId(id);
    setShowProblemPicker(false);
    setFeedback(null);
    setRecommendation(null);
    setExecution(null);
    setHintLevel(0);
    setHint(null);
    setHintError("");
    setLeftTab("Description");
    try {
      const q = await apiRequest(`/api/questions/${id}`);
      setQuestion(q);
      setCode(q.starter_code || "");
      setApiStatus("connected");
    } catch {
      setApiStatus("offline");
    }
  }

  async function submitCode(isSubmission = true) {
    if (!question || loading) return;
    // Ignore any hint response based on code that is now being re-executed.
    // Run keeps the visible hint sequence; Submit starts a fresh sequence.
    hintRequestId.current += 1;
    setHintLoading(false);
    if (isSubmission) {
      setHintLevel(0);
      setHint(null);
      setHintError("");
    }
    setLoading(true);
    setExecution(null);
    setFeedback(null);
    setRecommendation(null);
    setResultTab("Test Result");
    try {
      const result = await apiRequest("/api/execute", {
        method: "POST",
        body: JSON.stringify({ question_id: question.id, language: "cpp", code }),
      });
      setExecution(result);
      setApiStatus("connected");
      setLoading(false);

      if (isSubmission) {
      try {
        const feedbackResult = await apiRequest("/api/feedback", {
          method: "POST",
          body: JSON.stringify({
            question_id: question.id,
            passed: Boolean(result.passed),
            language: "cpp",
            code,
            results: Array.isArray(result.results) ? result.results : [],
            error_message: result.passed ? "" : (result.results?.find(test => !test.passed)?.status || result.status || "wrong_answer"),
            learner_mastery: { arrays: 0.6, loops: 0.45, binary_search: 0.3, recursion: 0.4 },
          }),
        });
        setFeedback(feedbackResult);
        // Feedback records the attempt; refresh persisted progress after it returns.
        await loadLearnerProfile();
      } catch (error) {
        setFeedback({
          feedback: `Execution completed, but feedback could not be loaded: ${error.message}`,
          candidate_misconception: null, confidence: 0, evidence_status: "feedback_unavailable",
        });
      }

      try {
        const rec = await apiRequest("/api/recommend", {
          method: "POST",
          body: JSON.stringify({
            question_id: question.id, passed: Boolean(result.passed), language: "cpp", code,
            learner_mastery: { arrays: 0.6, loops: 0.45, binary_search: 0.3, recursion: 0.4 },
          }),
        });
        setRecommendation(rec);
      } catch (error) {
        console.error("Recommendation request failed:", error);
      }
      }
    } catch (error) {
      setApiStatus("offline");
      setExecution({ status: "error", passed: false, summary: error.message || "Unable to contact the execution service.", results: [], evidence_status: "execution_unavailable" });
    } finally {
      setLoading(false);
    }
  }

  async function requestNextHint() {
    if (!question || hintLoading || hintLevel >= 3) return;
    const nextLevel = hintLevel + 1;
    const requestId = hintRequestId.current;
    const requestedQuestionId = question.id;
    setHintLoading(true);
    setHintError("");
    try {
      const result = await apiRequest("/api/hint", {
        method: "POST",
        body: JSON.stringify({
          question_id: question.id,
          level: nextLevel,
          code,
          results: Array.isArray(execution?.results) ? execution.results : [],
        }),
      });
      // Ignore a late response if the learner has run new code, changed
      // questions, or reset the hint sequence while this request was pending.
      if (requestId !== hintRequestId.current || requestedQuestionId !== question?.id) return;
      setHint(result);
      setHintLevel(nextLevel);
    } catch (error) {
      if (requestId === hintRequestId.current) {
        setHintError(error.message || "Could not load a hint. Check that the backend is running.");
      }
    } finally {
      if (requestId === hintRequestId.current) setHintLoading(false);
    }
  }

  function resetHints() {
    hintRequestId.current += 1;
    setHintLoading(false);
    setHintLevel(0);
    setHint(null);
    setHintError("");
  }

  const examples = useMemo(() => normalizeExamples(question), [question]);
  const filteredQuestions = questions.filter(q => `${q.title} ${q.difficulty} ${q.id}`.toLowerCase().includes(search.toLowerCase()));
  const constraints = question?.constraints;
  const constraintList = Array.isArray(constraints) ? constraints : (typeof constraints === "string" ? constraints.split("\n").filter(Boolean) : []);

  async function copyText(text) {
    try { await navigator.clipboard.writeText(String(text ?? "")); } catch { /* clipboard may be unavailable on localhost */ }
  }
  if (authChecking) {
    return (
      <div className="auth-loading">
        <h2>Loading Cognicode...</h2>
      </div>
    );
  }

  if (showAuth) {
    return (
      <AuthPage
        onLogin={(user) => {
          setCurrentUser(user);
          setActivePage("dashboard");
          setShowAuth(false);
        }}
        onBackHome={() => {
          console.log("Returning to landing page");
          setShowAuth(false);
          setCurrentUser(null);
        }}
      />
    );
  }

  if (!currentUser) {
    return (
      <CognicodeHome
        theme={theme}
        questionCount={questions.length}
        onAuth={() => setShowAuth(true)}
      />
    );
  }
  if (!currentUser) {
    return <CognicodeHome theme={theme} questionCount={questions.length} onAuth={() => setShowAuth(true)} />;
  }
  return (
    <div className={`app-shell theme-${theme}`} data-theme={theme}>
      <header className="global-header">
        <a className="brand" href="#top" aria-label="Cognicode home">
          <span className="brand-mark"><BrainCircuit size={25} strokeWidth={2.2} /></span>
          <span className="brand-name">Cognicode</span>
        </a>

        <nav className="main-nav" aria-label="Main navigation">
          <button className={`nav-link ${activePage === "dashboard" ? "active" : ""}`} type="button" onClick={() => setActivePage("dashboard")}>
            <Activity size={16} /> Dashboard
          </button>
          <button
            className={`nav-link ${activePage === "problems" || (activePage === "workspace" && leftTab === "Description") ? "active" : ""}`}
            type="button"
            onClick={() => { setActivePage("problems"); setShowProblemPicker(false); }}
          >
            <BookOpen size={16} /> Problems
          </button>

          <button
            className={`nav-link ${leftTab === "Concepts" ? "active" : ""}`}
            type="button"
            onClick={() => { setActivePage("workspace"); setLeftTab("Concepts"); }}
          >
            <Network size={16} /> Concepts
          </button>

          <button
            className={`nav-link ${leftTab === "Progress" ? "active" : ""}`}
            type="button"
            onClick={() => { setActivePage("workspace"); openProgress(); }}
          >
            <History size={16} /> My Progress
          </button>

          <button
            className={`nav-link ${leftTab === "AI Tutor" ? "active" : ""}`}
            type="button"
            onClick={() => { setActivePage("workspace"); setLeftTab("AI Tutor"); }}
          >
            <BrainCircuit size={16} /> AI Tutor
          </button>
        </nav>

        <div className="header-search">
          <Search size={16} />
          <input value={search} onChange={e => { setSearch(e.target.value); setShowProblemPicker(true); }} onFocus={() => setShowProblemPicker(true)} placeholder="Search problems, concepts..." aria-label="Search problems" />
          <kbd>Ctrl K</kbd>
          {showProblemPicker && <div className="problem-picker">
            {filteredQuestions.length ? filteredQuestions.slice(0, 8).map(q => (
              <button type="button" key={q.id} onClick={() => { chooseQuestion(q.id); setSearch(""); }}>
                <span>{q.title}</span><small>{q.difficulty || "Practice"}</small>
              </button>
            )) : <p>No matching problems</p>}
          </div>}
        </div>
        <div className={`api-indicator ${apiStatus}`} title={`API ${apiStatus}`}><span /> <span className="api-label">{apiStatus === "connected" ? "Connected" : apiStatus === "offline" ? "API offline" : "Connecting"}</span></div>
        <button
          className="theme-toggle"
          type="button"
          onClick={() => setTheme(current => current === "dark" ? "light" : "dark")}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
        <div className="cc-account-menu-wrap">
          <input ref={photoInputRef} className="cc-photo-input" type="file" accept="image/*" onChange={handleProfilePhotoChange} aria-label="Upload profile photo" />
          <button className="cc-account-trigger" type="button" aria-label="Open account menu" aria-expanded={showProfileMenu} onClick={() => setShowProfileMenu(value => !value)}>
            <UserAvatar photo={profilePhoto} initials={(currentUser?.full_name || currentUser?.name || currentUser?.username || currentUser?.email || "C").trim().slice(0, 1).toUpperCase()} className="cc-avatar-small" />
            <ChevronDown className="cc-account-chevron" size={15} />
          </button>
          {showProfileMenu && <>
            <button className="cc-menu-backdrop" aria-label="Close account menu" type="button" onClick={() => setShowProfileMenu(false)} />
            <div className="cc-account-dropdown">
              <div className="cc-dropdown-user"><UserAvatar photo={profilePhoto} initials={(currentUser?.full_name || currentUser?.name || currentUser?.username || currentUser?.email || "C").trim().slice(0, 1).toUpperCase()} className="cc-avatar-dropdown" /><div><strong>{currentUser?.full_name || currentUser?.name || currentUser?.username || "Cognicode learner"}</strong><small>{currentUser?.email || "Welcome back"}</small></div></div>
              <button type="button" onClick={() => photoInputRef.current?.click()}><UploadCloud size={17} /> {profilePhoto ? "Change profile photo" : "Upload profile photo"}</button>
              {profilePhoto && <button type="button" onClick={removeProfilePhoto}><X size={17} /> Remove profile photo</button>}
              <button type="button" onClick={() => { setActivePage("profile"); setShowProfileMenu(false); loadLearnerProfile(); }}><User size={17} /> My Profile <ChevronRight size={15} /></button>
              <button type="button" onClick={() => { openProgress(); setActivePage("workspace"); setShowProfileMenu(false); }}><TrendingUp size={17} /> Learning Progress</button>
              <button type="button" onClick={() => { setLeftTab("Concepts"); setActivePage("workspace"); setShowProfileMenu(false); }}><Bookmark size={17} /> Concepts</button>
              <button type="button" onClick={() => { setTheme(value => value === "dark" ? "light" : "dark"); setShowProfileMenu(false); }}><Settings size={17} /> Appearance <span className="cc-menu-hint">{theme}</span></button>
              <div className="cc-dropdown-divider" />
              <button className="cc-signout-item" type="button" onClick={() => { localStorage.removeItem("cognicode_token"); localStorage.removeItem("cognicode_user"); setCurrentUser(null); setShowProfileMenu(false); setActivePage("workspace"); setShowAuth(false); }}><LogOut size={17} /> Sign out</button>
            </div>
          </>}
        </div>
      </header>

      {activePage === "dashboard" ? <LearnerDashboard user={currentUser} profile={learnerProfile} questions={questions} onNavigate={(page) => { if (page === "concepts") { setLeftTab("Concepts"); setActivePage("workspace"); } else if (page === "tutor") { setLeftTab("AI Tutor"); setActivePage("workspace"); } else { setActivePage(page); } }} onOpenProblem={(id) => { chooseQuestion(id); setActivePage("workspace"); }} onOpenProgress={() => { setActivePage("workspace"); openProgress(); }} /> : activePage === "problems" ? <ProblemCatalog questions={questions} onChoose={(id) => { chooseQuestion(id); setActivePage("workspace"); }} onBackToWorkspace={() => setActivePage("workspace")} /> : activePage === "profile" ? <ProfilePage user={currentUser} photo={profilePhoto} profile={learnerProfile} questions={questions} loading={profileLoading} error={profileError} onRefresh={loadLearnerProfile} onBack={() => setActivePage("workspace")} /> : <main ref={workspaceRef} className={`workspace ${isResizing ? "is-resizing" : ""}`} style={{ "--problem-width": `${problemWidth}%` }} id="top" onClick={() => { if (showProblemPicker && !search) setShowProblemPicker(false); }}>
        <section className="problem-pane">
          <div className="pane-tabs">
            {["Description", "Editorial", "AI Tutor"].map(tab => <button key={tab} className={`pane-tab ${leftTab === tab ? "selected" : ""}`} onClick={() => setLeftTab(tab)} type="button">{tab}</button>)}
          </div>
          <div className="problem-content">
            {!question ? <div className="loading-state"><LoaderCircle className="spin" size={20} /> Loading problem…</div> : leftTab === "Description" ? <>
              <div className="problem-heading">
                <h1>{question.title}</h1>
                <span className={`difficulty ${String(question.difficulty || "medium").toLowerCase()}`}>{question.difficulty || "Practice"}</span>
                {questions.some(item => String(item.id) === String(question.id) && item.solved) && (
                  <span
                    className="cc-solved-heading-badge"
                    role="status"
                    aria-label="Problem solved"
                    style={{
                      marginLeft: "auto",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      color: "#22c55e",
                      fontWeight: 600,
                      fontSize: "14px",
                      whiteSpace: "nowrap"
                    }}
                  >
                    Solved <span aria-hidden="true">✓</span>
                  </span>
                )}
              </div>
              <div className="topic-tags">{(question.concepts || question.tags || []).map((tag, i) => <span key={`${tag}-${i}`}>{typeof tag === "string" ? tag.replaceAll("_", " ") : tag.name}</span>)}</div>
              <div className="description-text">{question.description}</div>
              {examples.map((example, index) => <section className="example-section" key={index}>
                <h3>Example {index + 1}:</h3>
                <div className="example-box">
                  <button className="copy-button" type="button" onClick={() => copyText(`Input:\n${example.input ?? ""}\nOutput:\n${example.output ?? ""}`)} aria-label="Copy example"><Copy size={14} /></button>
                  <strong>Input:</strong><pre>{example.input ?? ""}</pre>
                  <strong>Output:</strong><pre>{example.output ?? ""}</pre>
                  {example.explanation && <><strong>Explanation:</strong><p>{example.explanation}</p></>}
                </div>
              </section>)}
              {constraintList.length > 0 && <section className="constraints-section"><h3>Constraints:</h3><ul>{constraintList.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
              {question.input_format && <section className="extra-section"><h3>Input format</h3><p>{question.input_format}</p></section>}
              {question.output_format && <section className="extra-section"><h3>Output format</h3><p>{question.output_format}</p></section>}
            </> : leftTab === "Progress" ? <div className="progress-dashboard">
              <div className="progress-heading">
                <div><div className="tab-title"><FileText size={19} /><h2>Learning Progress</h2></div><p>Your saved attempts and concept mastery, based on recorded submissions.</p></div>
                <button type="button" className="progress-refresh" onClick={loadLearnerProfile} disabled={profileLoading}><RefreshCw size={14} className={profileLoading ? "spin" : ""} /> Refresh</button>
              </div>
              {profileLoading && !learnerProfile ? <div className="empty-state"><LoaderCircle size={18} className="spin" /> Loading learner profile…</div> : profileError ? <div className="progress-error"><AlertCircle size={17} /><span>{profileError} Check that the backend is running and has the learner profile endpoint.</span><button type="button" onClick={loadLearnerProfile}>Retry</button></div> : !learnerProfile || !learnerProfile.summary?.total_attempts ? <div className="progress-empty"><div className="progress-empty-icon"><Target size={23} /></div><h3>Your learning journey starts here</h3><p>No saved attempts were found for this account. Run or submit a solution, then refresh this panel to see your progress.</p><button type="button" onClick={() => setLeftTab("Description")}>Continue practicing</button></div> : <>
                <div className="progress-stat-grid">
                  <div className="progress-stat"><span>Total attempts</span><strong>{learnerProfile.summary.total_attempts}</strong><small>{learnerProfile.summary.questions_attempted} distinct problems</small></div>
                  <div className="progress-stat"><span>Accepted attempts</span><strong>{learnerProfile.summary.passed_attempts}</strong><small>{learnerProfile.summary.failed_attempts} unsuccessful</small></div>
                  <div className="progress-stat"><span>Success rate</span><strong>{Math.round((learnerProfile.summary.success_rate || 0) * 100)}%</strong><small>Across recorded attempts</small></div>
                </div>
                <section className="progress-section">
                  <div className="progress-section-title"><TrendingUp size={17} /><h3>Concept mastery</h3></div>
                  {Object.entries(learnerProfile.concepts || {}).length ? <div className="mastery-list">{Object.entries(learnerProfile.concepts).sort((a, b) => a[1].mastery - b[1].mastery).map(([name, stats]) => <div className="mastery-item" key={name}>
                    <div className="mastery-label"><span>{name.replaceAll("_", " ")}</span><strong>{Math.round((stats.mastery || 0) * 100)}%</strong></div>
                    <div className="mastery-track"><span style={{ width: `${Math.max(0, Math.min(100, (stats.mastery || 0) * 100))}%` }} /></div>
                    <small>{stats.attempts} attempt{stats.attempts === 1 ? "" : "s"} · {stats.passed} accepted · {stats.failed} failed</small>
                  </div>)}</div> : <p className="progress-muted">Concept-level estimates will appear when attempts include concept tags.</p>}
                  <p className="progress-note">Mastery is an estimate based on recorded attempts, not a validated measure of skill.</p>
                </section>
                <section className="progress-section">
                  <div className="progress-section-title"><AlertCircle size={17} /><h3>Areas to practice</h3></div>
                  {(learnerProfile.weak_concepts || []).length ? <div className="weak-tags">{learnerProfile.weak_concepts.slice(0, 5).map(item => <span key={item.concept}>{item.concept.replaceAll("_", " ")} <b>{Math.round((item.mastery || 0) * 100)}%</b></span>)}</div> : <p className="progress-muted">Not enough concept history yet.</p>}
                  {(learnerProfile.recurring_suspected_misconceptions || []).length > 0 && <div className="misconception-list"><h4>Recurring suspected misconceptions</h4>{learnerProfile.recurring_suspected_misconceptions.slice(0, 3).map(item => <div key={item.misconception}><span>{item.misconception.replaceAll("_", " ")}</span><small>{item.count} failed attempt{item.count === 1 ? "" : "s"}</small></div>)}<p>These are candidate patterns from failed attempts, not confirmed diagnoses.</p></div>}
                </section>
                <section className="progress-section">
                  <div className="progress-section-title"><History size={17} /><h3>Recent submissions</h3></div>
                  {(learnerProfile.recent_attempts || []).length ? <div className="recent-attempt-list">{learnerProfile.recent_attempts.slice(0, 8).map((attempt, index) => {
                    const knownQuestion = questions.find(item => item.id === attempt.question_id);
                    return <div className="recent-attempt" key={`${attempt.question_id}-${attempt.created_at}-${index}`}>
                      <span className={`recent-status ${attempt.passed ? "passed" : "failed"}`}>{attempt.passed ? <CheckCircle2 size={15} /> : <XCircle size={15} />}</span>
                      <div className="recent-attempt-main"><strong>{knownQuestion?.title || attempt.question_id}</strong><small>{attempt.diagnosis_type?.replaceAll("_", " ") || "submission"} · {attempt.created_at ? new Date(attempt.created_at).toLocaleString() : "Date unavailable"}</small></div>
                      <span className={`recent-result ${attempt.passed ? "passed" : "failed"}`}>{attempt.passed ? "Accepted" : "Needs work"}</span>
                    </div>;
                  })}</div> : <p className="progress-muted">No recent submissions found.</p>}
                </section>
              </>}
            </div> : leftTab === "AI Tutor" ? <div className="tab-content">
              <div className="tab-title"><BrainCircuit size={19} /><h2>Cognicode AI Tutor</h2></div>
              <p>Run your solution to give the tutor execution evidence. Cognicode can then connect failed test cases with a likely misconception and suggest a next step.</p>
              {feedback ? <div className="tutor-inline"><b>Feedback from your latest run</b><p>{feedback.feedback}</p>{feedback.explanation && <p>{feedback.explanation}</p>}{feedback.next_step && <p><b>Next step:</b> {feedback.next_step}</p>}{feedback.ai_hint && <p><b>AI hint:</b> {feedback.ai_hint}</p>}{feedback.confidence_label && <small>Diagnostic confidence: {feedback.confidence_label} · {feedback.diagnosis_source || "rule-based"}</small>}</div> : <div className="empty-state"><Lightbulb size={20} /><span>Your feedback will appear here after you run your code.</span></div>}
              <section className="tutor-inline hint-panel">
                <div className="tab-title"><Lightbulb size={18} /><h3>Progressive hints</h3></div>
                <p>Reveal one hint at a time. Later hints become more specific.</p>
                {hint && <div className="hint-message" aria-live="polite"><strong>Hint {hint.level || hintLevel} of 3</strong><p>{hint.hint}</p></div>}
                {hintError && <p className="progress-error" role="alert">{hintError}</p>}
                <div className="hint-actions">
                  <button className="submit-button" type="button" onClick={requestNextHint} disabled={!question || hintLoading || hintLevel >= 3}>
                    {hintLoading ? <><LoaderCircle size={15} className="spin" /> Loading hint…</> : hintLevel >= 3 ? "All hints revealed" : <><Lightbulb size={15} /> {hintLevel === 0 ? "Get Hint 1" : `Get Hint ${hintLevel + 1}`}</>}
                  </button>
                  <button className="text-button" type="button" onClick={resetHints} disabled={hintLoading || hintLevel === 0}>Reset hints</button>
                </div>
                <small>{hintLevel} of 3 hints revealed</small>
              </section>
            </div> : <div className="tab-content"><div className="tab-title"><FileText size={19} /><h2>{leftTab}</h2></div>{leftTab === "Concepts" ? (
              <KnowledgeGraph concepts={concepts} />
            ) : (
              <p>
                {leftTab === "Editorial"
                  ? "Editorial content is not provided by the current question API yet."
                  : "Choose a tab to explore your learning workspace."}
              </p>
            )}</div>}
          </div>
          <div className="problem-footer"><span>Problem {Math.max(questions.findIndex(q => q.id === selectedId) + 1, 1)}{questions.length ? ` of ${questions.length}` : ""}</span><button type="button" className="text-button" onClick={() => setShowProblemPicker(true)}>Switch problem <ChevronDown size={14} /></button></div>
        </section>

        <div
          className="workspace-splitter"
          role="separator"
          aria-label="Resize problem and code panels"
          aria-orientation="vertical"
          aria-valuemin={25}
          aria-valuemax={65}
          aria-valuenow={Math.round(problemWidth)}
          tabIndex={0}
          onPointerDown={handleSplitterPointerDown}
          onPointerMove={handleSplitterPointerMove}
          onPointerUp={handleSplitterPointerUp}
          onPointerCancel={handleSplitterPointerUp}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") setProblemWidth(width => Math.max(25, width - 2));
            if (event.key === "ArrowRight") setProblemWidth(width => Math.min(65, width + 2));
          }}
        >
          <span />
        </div>

        <section className="coding-pane">
          <div className="editor-toolbar">
            <button className="language-select" type="button" title="Current language"><span>C++17</span><ChevronDown size={15} /></button>
            <div className="toolbar-spacer" />
            <button className="icon-button" type="button" title="Reset code" onClick={() => { setCode(question?.starter_code || ""); setExecution(null); setFeedback(null); setRecommendation(null); }}><RotateCcw size={16} /></button>
            <button className="run-button" type="button" disabled={loading || !question} onClick={() => submitCode(false)}>{loading ? <LoaderCircle className="spin" size={16} /> : <Play size={15} fill="currentColor" />} Run</button>
            <button className="submit-button" type="button" disabled={loading || !question} onClick={submitCode}>{loading ? "Running…" : <><UploadCloud size={15} /> Submit</>}</button>
          </div>
          <div className="editor-heading"><span><Code2 size={15} /> Code</span><span>Compiled with C++17 · Isolated runner</span></div>
          <div className="editor-wrap">
            <div className="monaco-editor-wrap">
              <Editor
                height="100%"
                language="cpp"
                theme="vs-dark"
                value={code}
                onChange={(value) => setCode(value ?? "")}
                loading={<div className="editor-loading">Loading C++ editor...</div>}
                options={{
                  automaticLayout: true,
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "Monaco, Menlo, 'Ubuntu Mono', Consolas, 'Source Code Pro', monospace",
                  lineNumbers: "on",
                  lineNumbersMinChars: 3,
                  tabSize: 4,
                  insertSpaces: true,
                  detectIndentation: false,
                  automaticClosingBrackets: "always",
                  autoClosingQuotes: "always",
                  bracketPairColorization: { enabled: true },
                  scrollBeyondLastLine: false,
                  smoothScrolling: true,
                  wordWrap: "off",
                  renderLineHighlight: "line",
                  padding: { top: 14, bottom: 14 },
                  folding: true,
                  glyphMargin: false,
                  overviewRulerLanes: 0,
                  scrollbar: {
                    verticalScrollbarSize: 10,
                    horizontalScrollbarSize: 10,
                  },
                }}
              />
            </div>
          </div>
          <section className="results-pane">
            <div className="results-tabs">
              {["Test Result", "Console", "Submissions"].map(tab => <button type="button" key={tab} className={`results-tab ${resultTab === tab ? "selected" : ""}`} onClick={() => setResultTab(tab)}>{tab}</button>)}
              <button className="expand-results" type="button" title="Expand results" onClick={() => setResultTab(resultTab === "Test Result" ? "Console" : "Test Result")}><Maximize2 size={15} /></button>
            </div>
            <div className="results-content">
              {resultTab === "Test Result" ? !execution ? <div className="empty-state results-empty"><Play size={18} /><span>Run your code to see test results here.</span></div> : <>
                <div className={`run-summary ${execution.passed ? "passed" : "failed"}`}>
                  {execution.passed ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                  <strong>{execution.status === "error" ? "Execution unavailable" : execution.status === "compile_error" ? "Compilation failed" : execution.passed ? "Accepted" : `${(execution.results || []).filter(t => !t.passed).length} of ${(execution.results || []).length} test cases failed`}</strong>
                  <span className="run-time">{execution.execution_time_ms != null ? `${execution.execution_time_ms} ms` : ""}</span>
                </div>
                {execution.summary && <p className="execution-summary">{execution.summary}</p>}
                {execution.compile_output && <pre className="compiler-output">{execution.compile_output}</pre>}
                <div className="test-layout">
                  <div className="test-list">{(execution.results || []).map((test, index) => <button type="button" key={test.test_case ?? index} className={`test-list-item ${test.passed ? "pass" : "fail"} ${execution.selectedCase === index ? "active" : ""}`} onClick={() => setExecution(current => ({ ...current, selectedCase: index }))}>
                    {test.passed ? <CheckCircle2 size={16} /> : <XCircle size={16} />}<span>Test case {test.test_case ?? index + 1}</span><small>{test.status || (test.passed ? "Passed" : "Failed")}</small>
                  </button>)}</div>
                  <div className="test-detail">{(() => {
                    const tests = execution.results || [];
                    const selectedIndex = Math.min(execution.selectedCase ?? tests.findIndex(test => !test.passed), tests.length - 1);
                    const test = tests[selectedIndex >= 0 ? selectedIndex : 0];
                    if (!test) return <div className="empty-state"><CircleHelp size={18} /><span>No individual test details available.</span></div>;
                    return <>
                      <div className="test-detail-heading"><strong>Test case {test.test_case ?? selectedIndex + 1}</strong><span className={test.passed ? "status-pass" : "status-fail"}>{test.passed ? "Passed" : "Failed"}</span></div>
                      {test.input !== undefined && <div className="output-row"><label>Input</label><pre>{String(test.input || "(empty)")}</pre><button type="button" onClick={() => copyText(test.input)} aria-label="Copy input"><Copy size={13} /></button></div>}
                      {test.expected_output !== undefined && <div className="output-row"><label>Expected output</label><pre>{String(test.expected_output || "(empty)")}</pre><button type="button" onClick={() => copyText(test.expected_output)} aria-label="Copy expected output"><Copy size={13} /></button></div>}
                      {test.actual_output !== undefined && <div className="output-row"><label>Your output</label><pre>{String(test.actual_output || "(empty)")}</pre><button type="button" onClick={() => copyText(test.actual_output)} aria-label="Copy actual output"><Copy size={13} /></button></div>}
                      {(test.error || test.stderr) && <pre className="compiler-output">{test.error || test.stderr}</pre>}
                    </>;
                  })()}</div>
                </div>
                {feedback && <section className="ai-feedback">
                  <div className="feedback-header"><span className="feedback-icon"><BrainCircuit size={16} /></span><div><strong>Cognicode feedback</strong><small>{feedback.evidence_status || "Evidence status unavailable"}</small></div><span className="confidence">{Math.round((Number(feedback.confidence) || 0) * 100)}% confidence</span></div>
                  <p>{feedback.feedback || "No feedback message was returned."}</p>
                  <div className="feedback-meta"><span>Candidate misconception</span><strong>{feedback.candidate_misconception || "None flagged"}</strong></div>
                  {feedback.diagnostic_evidence && <p className="diagnostic-evidence">{feedback.diagnostic_evidence}</p>}
                  {feedback.first_failing_case && <div className="first-failing-case"><strong>First failing case</strong><span>Input: <code>{String(feedback.first_failing_case.input || "(empty)")}</code></span><span>Expected: <code>{String(feedback.first_failing_case.expected_output || "(empty)")}</code></span><span>Actual: <code>{String(feedback.first_failing_case.actual_output || "(empty)")}</code></span></div>}
                  {feedback.next_step && <div className="next-step"><Lightbulb size={15} /><span><strong>Next step:</strong> {feedback.next_step}</span></div>}
                </section>}
                {recommendation?.recommendation && <section className="recommendation"><strong>Recommended next</strong><span>{recommendation.recommendation.title}</span><p>{recommendation.reason}</p></section>}
              </> : resultTab === "Console" ? <div className="console-view">{execution?.compile_output || execution?.summary || "Console output will appear after running your code."}</div> : <div className="empty-state"><History size={18} /><span>Submission history is not available from the current backend yet.</span></div>}
            </div>
          </section>
        </section>
      </main>}
      <footer className="app-footer"><span>COGNICODE</span><span><span className={`footer-dot ${apiStatus}`} /> C++17 execution via isolated Docker containers</span></footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);