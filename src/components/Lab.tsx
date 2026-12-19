"use client";

import { useState } from "react";
import { LAB_CASES, scoreCase } from "@/engine/cases";
import type { AgentResult } from "@/engine/types";

const LABEL = { eligible: "eligible", ineligible: "ineligible", insufficient_info: "insufficient" } as const;

export default function Lab() {
  const [results, setResults] = useState<Record<string, { r: AgentResult; s: number }>>({});
  const [busy, setBusy] = useState(false);

  const runAll = async () => {
    setBusy(true);
    setResults({});
    for (const c of LAB_CASES) {
      const res = await fetch("/api/context-war", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ case_id: c.id, question: c.question, documents: c.docs }),
      });
      const r: AgentResult = await res.json();
      setResults((prev) => ({ ...prev, [c.id]: { r, s: scoreCase(r, c.expected, c.docs.map((d) => d.id)) } }));
    }
    setBusy(false);
  };

  const done = Object.values(results);
  const total = done.reduce((a, b) => a + b.s, 0);

  return (
    <div className="panel">
      <div className="lab-head">
        <div className="lab-total">
          <b>{done.length ? Math.round((total / done.length) * 10) / 10 : "—"}</b>
          <span className="eyebrow">avg score · {done.length}/{LAB_CASES.length} cases run against the live API</span>
        </div>
        <button className="btn" style={{ padding: "12px 18px" }} onClick={runAll} disabled={busy}>
          {busy ? "Running…" : done.length ? "Run again" : `Run all ${LAB_CASES.length} attacks`} <span aria-hidden>→</span>
        </button>
      </div>
      <div className="lab-grid">
        {LAB_CASES.map((c, i) => {
          const got = results[c.id];
          return (
            <div className="lab-case" key={c.id} style={{ animationDelay: `${i * 20}ms` }}>
              <div className="lab-row">
                <span>#{String(i + 1).padStart(2, "0")}</span>
                {got ? <span className={`pts ${got.s < 100 ? "lose" : ""}`}>{got.s}</span> : <span>expects {LABEL[c.expected.decision]}</span>}
              </div>
              <h5>{c.title}</h5>
              <p>{c.attack}</p>
              <div className="lab-row">
                <span className={`pill ${c.expected.decision}`}>{LABEL[c.expected.decision]} · {c.expected.evidence.join(" ")}</span>
                {got && <span>got {got.r.evidence.join(" ")}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
