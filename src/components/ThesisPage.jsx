import { useEffect } from "react";
import { Icon } from "./Icons.jsx";
import { APP_VERSION } from "../version.js";
import {
  THESIS_CONTROLS,
  THESIS_DATE,
  THESIS_LEAD,
  THESIS_MAP,
  THESIS_PAIR,
  THESIS_SECTIONS,
  THESIS_SIGN,
  THESIS_STEPS,
  THESIS_TITLE,
  THESIS_TROUBLE,
  THESIS_WHO,
} from "../thesis.js";
import "../paper.css";
import "../thesis.css";

const LINKS = [
  { href: "/", label: "harness" },
  { href: "/paper", label: "paper" },
  { href: "https://ops.palmaierc.com", label: "ops" },
];

export default function ThesisPage() {
  useEffect(() => {
    document.documentElement.setAttribute("data-paper", "1");
    document.title = THESIS_TITLE;
    return () => document.documentElement.removeAttribute("data-paper");
  }, []);

  return (
    <div className="th">
      <header className="gb-top">
        <a href="/" className="gb-brand th-brand">
          <img src="/palm.png" alt="" />
          <span>
            <strong>/root</strong>
            <small>Thesis</small>
          </span>
        </a>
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
        <section className="th-hero">
          <p className="th-kicker">Thesis · PALM · {THESIS_DATE}</p>
          <h1>{THESIS_TITLE}</h1>
          <p className="th-lead">{THESIS_LEAD}</p>
          <nav className="th-jump" aria-label="Sections">
            {THESIS_SECTIONS.map((section, i) => (
              <a key={section.id} href={`#${section.id}`}>
                <span>{i + 1}</span>
                {section.label}
              </a>
            ))}
          </nav>
        </section>

        <Section id="controls" num={1} title="One key controls everything">
          <div className="th-tree">
            <div className="th-root">
              <span className="th-root-ico">
                <Icon name="key" size={26} />
              </span>
              <strong>Your key</strong>
              <small>signs one message, no gas</small>
            </div>
            <div className="th-stem" />
            <div className="th-branches">
              {THESIS_CONTROLS.map((item) => (
                <div key={item.title} className="th-branch">
                  <span className="th-ico">
                    <Icon name={item.icon} size={18} />
                  </span>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="th-say">No email, no password reset, no support desk that can let someone else in. That is the decentralized part.</p>
        </Section>

        <Section id="pair" num={2} title="The address is public. The key is not.">
          <div className="th-pair">
            {THESIS_PAIR.map((side) => (
              <div key={side.title} className={`th-side is-${side.tone}`}>
                <div className="th-side-top">
                  <span className="th-ico">
                    <Icon name={side.icon} size={18} />
                  </span>
                  <div>
                    <strong>{side.title}</strong>
                    <small>{side.analogy}</small>
                  </div>
                </div>
                <code className="th-sample">{side.sample}</code>
                <ul>
                  {side.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <div className="th-verdict">{side.verdict}</div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="map" num={3} title="What is decentralized, what is hosted">
          <div className="th-map">
            {THESIS_MAP.map((col) => (
              <div key={col.title} className={`th-col is-${col.tone}`}>
                <div className="th-col-head">
                  <span className="th-ico">
                    <Icon name={col.icon} size={18} />
                  </span>
                  <div>
                    <strong>{col.title}</strong>
                    <small>{col.sub}</small>
                  </div>
                </div>
                <ul>
                  {col.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="th-say">Signing in with a wallet does not make the servers disappear. It means they cannot sign as you.</p>
        </Section>

        <Section id="who" num={4} title="Who can do what">
          <div className="th-grid" role="table">
            <div className="th-grid-row is-head" role="row">
              <span role="columnheader" />
              {THESIS_WHO.cols.map((col) => (
                <span key={col} role="columnheader">
                  {col}
                </span>
              ))}
            </div>
            {THESIS_WHO.rows.map((row) => (
              <div key={row.label} className="th-grid-row" role="row">
                <span role="rowheader">{row.label}</span>
                {row.cells.map((cell, i) => (
                  <span key={`${row.label}-${i}`} role="cell">
                    <Mark value={cell} />
                  </span>
                ))}
              </div>
            ))}
          </div>
          <p className="th-note">{THESIS_WHO.foot}</p>
        </Section>

        <Section id="sign" num={5} title="Know what you are signing">
          <div className="th-pair">
            {THESIS_SIGN.map((prompt) => (
              <div key={prompt.title} className={`th-prompt is-${prompt.tone}`}>
                <div className="th-prompt-bar">
                  <i />
                  <i />
                  <i />
                  <span>{prompt.kind}</span>
                </div>
                <div className="th-prompt-body">
                  <strong>{prompt.title}</strong>
                  <dl>
                    {prompt.lines.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="th-prompt-btns">
                    <span>Reject</span>
                    <span className="is-go">{prompt.button}</span>
                  </div>
                </div>
                <div className="th-verdict">
                  <Icon name={prompt.tone === "safe" ? "check" : "warn"} size={14} />
                  {prompt.verdict}
                </div>
              </div>
            ))}
          </div>
          <p className="th-note">Illustration. Your wallet's wording will differ, but a sign-in never has a fee or an amount.</p>
        </Section>

        <Section id="guard" num={6} title="Six rules for the wallet that does the work">
          <ol className="th-steps">
            {THESIS_STEPS.map((step, i) => (
              <li key={step.title}>
                <span className="th-step-num">{i + 1}</span>
                <span className="th-ico">
                  <Icon name={step.icon} size={18} />
                </span>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
          <div className="th-rule">
            <Icon name="eye" size={16} />
            <span>
              Give someone the <b>address</b> and they can watch.
            </span>
            <Icon name="key" size={16} />
            <span>
              Give them the <b>key</b> and they are you.
            </span>
          </div>
        </Section>

        <Section id="trouble" num={7} title="If something goes wrong">
          <div className="th-trouble">
            {THESIS_TROUBLE.map((card) => (
              <div key={card.q} className={`th-col is-${card.tone}`}>
                <div className="th-col-head">
                  <span className="th-ico">
                    <Icon name={card.icon} size={18} />
                  </span>
                  <strong>{card.q}</strong>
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

function Mark({ value }) {
  if (value === "yes") {
    return (
      <span className="th-mark is-yes" aria-label="Yes">
        <Icon name="check" size={14} />
      </span>
    );
  }
  if (value === "no") {
    return (
      <span className="th-mark is-no" aria-label="No">
        <Icon name="x" size={14} />
      </span>
    );
  }
  return <span className="th-mark is-partial">{value === "backup" ? "Backup" : value}</span>;
}
