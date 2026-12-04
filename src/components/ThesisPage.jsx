import { useEffect, useMemo, useState } from "react";
import { Icon } from "./Icons.jsx";
import { APP_VERSION } from "../version.js";
import {
  CLAIM_CASES,
  CLAIM_HOSTED,
  CLAIM_YOURS,
  CREDIT_NOTES,
  CREDIT_POOLS,
  CREDIT_RULE,
  LIMITS,
  MAP_LEGEND,
  PROMPT_NOTE,
  PROMPTS,
  RULES,
  SECRETS,
  SEES,
  SEQ_AGENT,
  SEQ_SIGNIN,
  SEQ_TURN,
  THESIS_DATE,
  THESIS_LEAD,
  THESIS_NAV,
  THESIS_TITLE,
  TROUBLE,
} from "../thesis.js";
import "../paper.css";
import "../thesis.css";

const LINKS = [
  { href: "/", label: "harness" },
  { href: "/paper", label: "paper" },
  { href: "https://ops.palmaierc.com", label: "ops" },
];

export default function ThesisPage() {
  const ids = useMemo(() => THESIS_NAV.flatMap((group) => group.items.map((item) => item.id)), []);
  const labels = useMemo(() => Object.fromEntries(THESIS_NAV.flatMap((group) => group.items.map((item) => [item.id, item.label]))), []);
  const [active, setActive] = useState(ids[0]);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-paper", "1");
    document.title = THESIS_TITLE;
    const nodes = ids.map((id) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActive(visible.target.id);
      },
      { rootMargin: "-18% 0px -70% 0px", threshold: [0.05, 0.35] },
    );
    nodes.forEach((node) => io.observe(node));
    // The page loads after the browser has already tried the #anchor, so go there again.
    const wanted = decodeURIComponent(window.location.hash.slice(1));
    if (wanted) document.getElementById(wanted)?.scrollIntoView();
    return () => {
      io.disconnect();
      document.documentElement.removeAttribute("data-paper");
    };
  }, [ids]);

  let count = 0;
  const number = () => {
    count += 1;
    return count;
  };

  return (
    <div className="gb th">
      {navOpen && <button type="button" className="gb-scrim" aria-label="Close contents" onClick={() => setNavOpen(false)} />}
      <aside className={`gb-side${navOpen ? " is-open" : ""}`}>
        <a href="/" className="gb-brand">
          <img src="/palm.png" alt="" />
          <span>
            <strong>/root</strong>
            <small>Thesis</small>
          </span>
        </a>
        <nav className="gb-nav" aria-label="Contents">
          {THESIS_NAV.map((group) => (
            <div key={group.title} className="th-nav-group">
              <div className="th-nav-title">{group.title}</div>
              {group.items.map((item) => (
                <a key={item.id} href={`#${item.id}`} className={active === item.id ? "is-active" : ""} onClick={() => setNavOpen(false)}>
                  {item.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="gb-side-foot">
          {THESIS_DATE} · {APP_VERSION}
        </div>
      </aside>

      <div className="gb-main">
        <header className="gb-top">
          <button type="button" className="gb-menu" aria-label="Contents" onClick={() => setNavOpen(true)}>
            <Icon name="menu" size={16} />
          </button>
          <div className="gb-crumb">
            <a href="/">/root</a>
            <Icon name="chevron-right" size={12} />
            <span>Thesis</span>
            <Icon name="chevron-right" size={12} />
            <span>{labels[active]}</span>
          </div>
          <nav className="gb-links">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
            <button type="button" onClick={() => window.print()}>
              Print
            </button>
          </nav>
        </header>

        <main className="th-main">
          <header className="th-hero">
            <p className="th-kicker">Thesis · PALM · {THESIS_DATE}</p>
            <h1>{THESIS_TITLE}</h1>
            <p className="th-lead">{THESIS_LEAD}</p>
          </header>

          <Section id="claim" num={number()} title="What is decentralized, and what is not">
            <div className="th-split">
              <Side tone="you" title="Held by you" sub="Decentralized" items={CLAIM_YOURS} />
              <Side tone="palm" title="Run on servers" sub="Hosted" items={CLAIM_HOSTED} />
            </div>
            <div className="th-cases">
              {CLAIM_CASES.map((row) => (
                <div key={row.when} className="th-case">
                  <strong>{row.when}</strong>
                  <span>{row.then}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section id="parts" num={number()} title="The parts and how they connect">
            <figure className="th-fig">
              <SystemMap map={MAP_WIDE} />
              <SystemMap map={MAP_TALL} />
            </figure>
            <ol className="th-legend">
              {MAP_LEGEND.map((line, i) => (
                <li key={line}>
                  <b>{i + 1}</b>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="signin" num={number()} title="Signing in">
            <p className="th-intro">There is no password. The wallet signs one message, you type an authenticator code, and Ops answers with a session token.</p>
            <Sequence {...SEQ_SIGNIN} />
          </Section>

          <Section id="turn" num={number()} title="What happens when you send one message">
            <Sequence {...SEQ_TURN} />
          </Section>

          <Section id="agent" num={number()} title="Agent mode: who does the work">
            <p className="th-intro">The model only writes text. Your browser carries out each tool with your session token, so a run stops when the tab closes.</p>
            <Sequence {...SEQ_AGENT} />
            <ul className="th-notes">
              <li>Every write is a commit, so the repository history is the undo.</li>
              <li>Web lookups run on the Hamrin server. The sites it reads see that server, not you.</li>
            </ul>
          </Section>

          <Section id="credits" num={number()} title="Credits">
            <div className="th-rule">
              {CREDIT_RULE.map((part, i) => (
                <div key={part.unit} className="th-rule-part">
                  {i > 0 && <span className="th-rule-eq">=</span>}
                  <div className="th-rule-tile">
                    <strong>{part.value}</strong>
                    <span>{part.unit}</span>
                    <small>{part.note}</small>
                  </div>
                </div>
              ))}
            </div>
            <div className="th-pools">
              {CREDIT_POOLS.map((pool, i) => (
                <div key={pool.title} className="th-pool">
                  <small>Spent {["first", "second", "last"][i]}</small>
                  <strong>{pool.title}</strong>
                  <em>{pool.amount}</em>
                  <p>{pool.body}</p>
                </div>
              ))}
            </div>
            <ul className="th-notes">
              {CREDIT_NOTES.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Section>

          <Section id="limits" num={number()} title="Limits">
            <div className="th-stats">
              {LIMITS.map((item) => (
                <div key={item.label} className="th-stat">
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                  {item.note && <small>{item.note}</small>}
                </div>
              ))}
            </div>
          </Section>

          <Section id="sees" num={number()} title="Who can see what">
            <div className="th-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col" />
                    {SEES.cols.map((col) => (
                      <th key={col} scope="col">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SEES.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {row.cells.map((cell, i) => (
                        <td key={`${row.label}-${i}`} data-col={SEES.cols[i]}>
                          <Mark value={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="th-notes">
              {SEES.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Section>

          <Section id="secrets" num={number()} title="Three things to tell apart">
            <div className="th-three">
              {SECRETS.map((item) => (
                <div key={item.title} className={`th-card is-${item.tone}`}>
                  <div className="th-card-head">
                    <span className="th-ico">
                      <Icon name={item.icon} size={18} />
                    </span>
                    <strong>{item.title}</strong>
                  </div>
                  <code className="th-sample">{item.sample}</code>
                  <dl>
                    {item.rows.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </Section>

          <Section id="prompts" num={number()} title="What the wallet asks you to sign">
            <div className="th-two">
              {PROMPTS.map((prompt) => (
                <div key={prompt.title} className={`th-card th-prompt is-${prompt.tone}`}>
                  <small>{prompt.kind}</small>
                  <strong>{prompt.title}</strong>
                  <dl>
                    {prompt.lines.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="th-verdict">
                    <Icon name={prompt.tone === "danger" ? "warn" : "check"} size={14} />
                    <span>{prompt.verdict}</span>
                  </div>
                </div>
              ))}
            </div>
            <ul className="th-notes">
              <li>{PROMPT_NOTE}</li>
            </ul>
          </Section>

          <Section id="rules" num={number()} title="Eight rules for the wallet that does the work">
            <ol className="th-rules">
              {RULES.map((rule, i) => (
                <li key={rule.title}>
                  <span className="th-ico">
                    <Icon name={rule.icon} size={18} />
                  </span>
                  <div>
                    <strong>
                      {i + 1}. {rule.title}
                    </strong>
                    <p>{rule.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="trouble" num={number()} title="If something goes wrong">
            <div className="th-three">
              {TROUBLE.map((card) => (
                <div key={card.title} className={`th-card is-${card.tone}`}>
                  <div className="th-card-head">
                    <span className="th-ico">
                      <Icon name={card.icon} size={18} />
                    </span>
                    <strong>{card.title}</strong>
                  </div>
                  <ol className="th-flow">
                    {card.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </Section>

          <footer className="gb-foot">
            <span>
              Product rules as of {THESIS_DATE}. Not legal advice. chat.useroot.sh/{APP_VERSION}.
            </span>
            <span className="th-foot-links">
              <a href="/paper">Privacy paper</a>
              <a href="/">Open the harness</a>
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}

function Section({ id, num, title, children }) {
  return (
    <section id={id} className="th-section">
      <h2>
        <span className="th-num">{num}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Side({ tone, title, sub, items }) {
  return (
    <div className={`th-side is-${tone}`}>
      <div className="th-side-head">
        <strong>{title}</strong>
        <small>{sub}</small>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.title}>
            <span className="th-ico">
              <Icon name={item.icon} size={18} />
            </span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mark({ value }) {
  if (value === "yes") {
    return (
      <span className="th-mark is-yes">
        <Icon name="check" size={13} />
        <i>Yes</i>
      </span>
    );
  }
  if (value === "no") {
    return (
      <span className="th-mark is-no">
        <Icon name="x" size={13} />
        <i>No</i>
      </span>
    );
  }
  return <span className="th-mark is-part">In part</span>;
}

// A sequence chart on a wide screen and a list of steps on a phone, from the same rows.
function Sequence({ actors, steps }) {
  const at = Object.fromEntries(actors.map((actor, i) => [actor.id, i]));
  return (
    <div className="sq" style={{ "--cols": actors.length }}>
      <div className="sq-head">
        {actors.map((actor) => (
          <div key={actor.id} className={`sq-actor is-${actor.tone}`}>
            <span className="th-ico">
              <Icon name={actor.icon} size={17} />
            </span>
            {actor.label}
          </div>
        ))}
      </div>
      <div className="sq-wrap">
        <div className="sq-lines" aria-hidden="true">
          {actors.map((actor) => (
            <i key={actor.id} />
          ))}
        </div>
        <ol className="sq-body">
          {steps.map((step, i) => {
            const a = at[step.from];
            const b = at[step.to];
            const low = Math.min(a, b);
            const high = Math.max(a, b);
            const way = a === b ? "is-self" : a < b ? "is-right" : "is-left";
            return (
              <li key={`${i}-${step.from}-${step.to}`} className={`sq-step ${way}`}>
                <div className="sq-msg" style={{ gridColumn: `${low + 1} / ${high + 2}`, "--span": high - low + 1 }}>
                  <div className="sq-route">
                    <b>{i + 1}</b>
                    <span className={`is-${actors[a].tone}`}>{actors[a].label}</span>
                    {a !== b && (
                      <>
                        <Icon name="chevron-right" size={12} />
                        <span className={`is-${actors[b].tone}`}>{actors[b].label}</span>
                      </>
                    )}
                  </div>
                  <div className="sq-label">
                    <span>
                      <b>{i + 1}</b>
                      {step.code ? <code>{step.code}</code> : step.label}
                    </span>
                  </div>
                  {a !== b && <div className="sq-arrow" />}
                  {step.detail && <div className="sq-detail">{step.detail}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

// The same eight connections drawn twice: across for a wide screen, down for a phone.
// Edges are listed in the order of MAP_LEGEND, so edge 1 is legend line 1.
const MAP_WIDE = {
  id: "wide",
  box: "0 0 920 430",
  zones: [
    { tone: "you", x: 16, y: 16, w: 228, h: 398, title: "Your device" },
    { tone: "palm", x: 318, y: 16, w: 284, h: 398, title: "Run by PALM" },
    { tone: "out", x: 676, y: 16, w: 228, h: 398, title: "Outside" },
  ],
  nodes: [
    { x: 36, y: 74, w: 188, h: 64, title: "Wallet", sub: "holds the key" },
    { x: 36, y: 236, w: 188, h: 84, title: "Browser", sub: "app and session token" },
    { x: 366, y: 64, w: 188, h: 60, title: "chat.useroot.sh", sub: "app files" },
    { x: 366, y: 170, w: 188, h: 72, title: "Hamrin server", sub: "chats, notes, credits" },
    { x: 366, y: 300, w: 188, h: 72, title: "Ops", sub: "git, builds, sites, domains" },
    { x: 696, y: 150, w: 188, h: 64, title: "Model host", sub: "another company" },
    { x: 696, y: 284, w: 188, h: 64, title: "Ethereum", sub: "$PALM balance and stake" },
  ],
  edges: [
    { d: "M130 142 V232", at: [130, 187], both: true },
    { d: "M224 252 L362 96", at: [293, 174] },
    { d: "M224 278 L362 208", at: [293, 243] },
    { d: "M224 304 L362 335", at: [293, 319.5] },
    { d: "M460 242 V296", at: [460, 269] },
    { d: "M554 196 L692 183", at: [623, 189.5] },
    { d: "M554 222 L692 314", at: [623, 268] },
    { d: "M130 320 V392 H790 V352", at: [460, 392] },
  ],
};

const MAP_TALL = {
  id: "tall",
  box: "0 0 362 474",
  zones: [
    { tone: "you", x: 3, y: 6, w: 356, h: 106, title: "Your device" },
    { tone: "palm", x: 3, y: 150, w: 356, h: 182, title: "Run by PALM" },
    { tone: "out", x: 3, y: 362, w: 356, h: 106, title: "Outside" },
  ],
  nodes: [
    { x: 14, y: 38, w: 116, h: 56, title: "Wallet", sub: "holds the key" },
    { x: 200, y: 38, w: 120, h: 56, title: "Browser", sub: "app, session token" },
    { x: 12, y: 182, w: 124, h: 52, title: "chat.useroot.sh", sub: "app files" },
    { x: 214, y: 182, w: 120, h: 52, title: "Ops", sub: "git, sites, domains" },
    { x: 111, y: 264, w: 120, h: 52, title: "Hamrin server", sub: "chats and credits" },
    { x: 20, y: 396, w: 120, h: 52, title: "Model host", sub: "another company" },
    { x: 200, y: 396, w: 120, h: 52, title: "Ethereum", sub: "$PALM balances" },
  ],
  edges: [
    { d: "M134 66 H196", at: [165, 66], both: true },
    { d: "M203 94 L96 178", at: [150, 136] },
    { d: "M225 94 L171 164 V260", at: [171, 216] },
    { d: "M280 94 V178", at: [280, 136] },
    { d: "M216 264 L262 238", at: [239, 251] },
    { d: "M150 316 L96 392", at: [123, 354] },
    { d: "M195 316 L246 392", at: [220, 354] },
    { d: "M320 66 H346 V422 H324", at: [346, 300] },
  ],
};

function SystemMap({ map }) {
  const head = `th-head-${map.id}`;
  const small = map.id === "tall";
  return (
    <svg
      className={`th-map is-${map.id}`}
      viewBox={map.box}
      role="img"
      aria-label="Your wallet and browser, the three services PALM runs, and the two outside parties, with the eight connections listed below."
    >
      <defs>
        <marker id={head} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 z" />
        </marker>
      </defs>
      {map.zones.map((zone) => (
        <g key={zone.title} className={`th-zone is-${zone.tone}`}>
          <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} rx="14" />
          <text x={zone.x + (small ? 12 : 18)} y={zone.y + (small ? 21 : 28)}>
            {zone.title}
          </text>
        </g>
      ))}
      {map.edges.map((edge) => (
        <path key={edge.d} className="th-edge" d={edge.d} markerEnd={`url(#${head})`} markerStart={edge.both ? `url(#${head})` : undefined} />
      ))}
      {map.nodes.map((node) => (
        <g key={node.title} className="th-node">
          <rect x={node.x} y={node.y} width={node.w} height={node.h} rx="10" />
          <text className="th-node-title" x={node.x + (small ? 10 : 14)} y={node.y + (small ? 22 : 27)}>
            {node.title}
          </text>
          <text className="th-node-sub" x={node.x + (small ? 10 : 14)} y={node.y + (small ? 39 : 46)}>
            {node.sub}
          </text>
        </g>
      ))}
      {map.edges.map((edge, i) => (
        <g key={`n-${edge.d}`} className="th-badge">
          <circle cx={edge.at[0]} cy={edge.at[1]} r="11" />
          <text x={edge.at[0]} y={edge.at[1] + 4}>
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
