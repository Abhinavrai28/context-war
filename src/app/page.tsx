import Lab from "@/components/Lab";
import Workbench from "@/components/Workbench";
import { LAB_CASES } from "@/engine/cases";

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Abhinavrai28/context-war";

export default function Home() {
  return (
    <>
      <nav className="nav">
        <div className="wrap">
          <a className="brand" href="#top"><span className="brand-mark">C</span>Context War</a>
          <div className="nav-links">
            <a href="#bench">Workbench</a>
            <a href="#lab">Attack lab</a>
            <a href="#method">Method</a>
            <a href="#api">API</a>
          </div>
          <a className="nav-cta" href={REPO} target="_blank" rel="noreferrer">Source <span aria-hidden>↗</span></a>
        </div>
      </nav>

      <header className="hero" id="top">
        <div className="wrap hero-grid">
          <div>
            <div className="hero-tag eyebrow"><span className="dot" /> Klymb Vibe Code Hackathon · Problem 1</div>
            <h1>Thirty records.<br />Five citations.<br /><em>One verdict.</em></h1>
            <p className="hero-lede">
              An eligibility agent for a fictional campus placement office. It reads the whole packet, throws out drafts,
              rumours and overwritten records, and proves its answer with the fewest documents possible.
            </p>
          </div>
          <div className="hero-stats">
            <div className="stat"><b>0</b><span>API keys, models or paid calls</span></div>
            <div className="stat"><b>~10<span style={{ fontSize: 22 }}>ms</span></b><span>to judge a 30-record packet</span></div>
            <div className="stat"><b>{LAB_CASES.length}</b><span>adversarial packets in the lab</span></div>
            <div className="stat"><b>100%</b><span>same input, same answer</span></div>
          </div>
        </div>
      </header>

      <section className="section" id="bench">
        <div className="wrap">
          <div className="section-head">
            <h2>The workbench</h2>
            <p>Pick an attack or paste your own packet. Every request goes through the real <code className="mono">POST /api/context-war</code> endpoint. Cited records light up; drafts get struck through; rumours get hatched. Click any record to read it in full.</p>
          </div>
          <Workbench />
        </div>
      </section>

      <section className="section" id="lab">
        <div className="wrap">
          <div className="section-head">
            <h2>The attack lab</h2>
            <p>Each packet has 30 records and targets one trap from the brief: outdated policies, misleading messages, corrections, conflicts, missing evidence, and single facts that flip the answer. Scored live with the official formula: 40 for the decision plus 120 × matches ÷ (submitted + expected) for evidence.</p>
          </div>
          <Lab />
        </div>
      </section>

      <section className="section" id="method">
        <div className="wrap">
          <div className="section-head">
            <h2>How it decides</h2>
            <p>No language model sits in the decision path. A rule-based reader turns prose into facts, and a small judge applies the placement office&apos;s authority rules. That makes every verdict repeatable, instant and explainable down to the sentence it came from.</p>
          </div>
          <div className="steps">
            <div className="step"><div className="n">01</div><h3>Read</h3><p>Every record is classified as policy, record, correction, message or noise, then mined for rules (CGPA ≥ 7.0) and facts (CGPA 7.2), with the exact quote kept.</p></div>
            <div className="step"><div className="n">02</div><h3>Rank authority</h3><p>Official beats unofficial. Final beats draft. Revised beats original. Correction beats record beats provisional. Superseded records are dropped.</p></div>
            <div className="step"><div className="n">03</div><h3>Judge</h3><p>Each rule is tested against the strongest surviving fact. One proven failure rules the student out. Gaps or equal-rank conflicts mean insufficient information.</p></div>
            <div className="step"><div className="n">04</div><h3>Cite the minimum</h3><p>Ineligible cites one rule and one fact. Eligible cites each rule&apos;s policy and each fact&apos;s record. Never more than five, never an unknown ID.</p></div>
          </div>
          <div className="rules">
            <div className="rule"><code>R1</code>WhatsApp forwards, hearsay and self-declarations are read but never trusted.</div>
            <div className="rule"><code>R2</code>A final policy for the drive silently replaces every draft.</div>
            <div className="rule"><code>R3</code>“Correction to D3” replaces D3, even if it never repeats the name.</div>
            <div className="rule"><code>R4</code>Shared reports are split by student so Ravi&apos;s backlog never lands on Asha.</div>
            <div className="rule"><code>R5</code>Policies for other companies are recognised and ignored.</div>
            <div className="rule"><code>R6</code>If the engine ever fails, it still returns a valid, honest answer.</div>
          </div>
        </div>
      </section>

      <section className="section" id="api">
        <div className="wrap">
          <div className="section-head">
            <h2>The endpoint</h2>
            <p>Accepts <code className="mono">case_id</code>/<code className="mono">caseId</code>, a question, and documents as an array of objects (any fields) or an id→text map. Returns exactly the two required fields. Add <code className="mono">?explain=1</code> for the proof trace.</p>
          </div>
          <div className="api">
            <div>
              <h4 className="eyebrow">Request</h4>
              <pre>{`curl -X POST $HOST/api/context-war \\
  -H "content-type: application/json" \\
  -d '{
  `}<span className="k">&quot;case_id&quot;</span>{`: `}<span className="s">&quot;demo&quot;</span>{`,
  `}<span className="k">&quot;question&quot;</span>{`: `}<span className="s">&quot;Does Asha qualify for Nexa?&quot;</span>{`,
  `}<span className="k">&quot;documents&quot;</span>{`: [
    { `}<span className="k">&quot;id&quot;</span>{`: `}<span className="s">&quot;D1&quot;</span>{`, `}<span className="k">&quot;text&quot;</span>{`: `}<span className="s">&quot;Final: CGPA ≥ 7.0, zero active backlogs&quot;</span>{` },
    { `}<span className="k">&quot;id&quot;</span>{`: `}<span className="s">&quot;D2&quot;</span>{`, `}<span className="k">&quot;text&quot;</span>{`: `}<span className="s">&quot;Draft: CGPA 7.5&quot;</span>{` },
    `}<span className="c">{`// … 28 more`}</span>{`
  ]
}'`}</pre>
            </div>
            <div>
              <h4 className="eyebrow">Response</h4>
              <pre>{`{
  `}<span className="k">&quot;case_id&quot;</span>{`: `}<span className="s">&quot;CW-001&quot;</span>{`,
  `}<span className="k">&quot;decision&quot;</span>{`: `}<span className="s">&quot;eligible&quot;</span>{`,
  `}<span className="k">&quot;evidence&quot;</span>{`: [`}<span className="s">&quot;D1&quot;</span>{`, `}<span className="s">&quot;D3&quot;</span>{`, `}<span className="s">&quot;D5&quot;</span>{`]
}

`}<span className="c">{`// decision: eligible | ineligible | insufficient_info
// evidence: 1–5 distinct IDs from the packet
// 400 on malformed input, never a 5xx for odd packets`}</span></pre>
            </div>
          </div>
        </div>
      </section>

      <footer>
        <div className="wrap">
          <span>Context War · fictional data only · built for the Klymb Vibe Code Hackathon, Dec 2026</span>
          <span className="mono">deterministic · keyless · open source</span>
        </div>
      </footer>
    </>
  );
}
