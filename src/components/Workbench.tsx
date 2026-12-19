"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LAB_CASES, scoreCase, type LabDoc } from "@/engine/cases";
import type { AgentResult, DocExtraction, Trace } from "@/engine/types";

type Response = AgentResult & { trace: Trace };
type Role = "policy" | "draft" | "superseded" | "otherdrive" | "record" | "correction" | "message" | "other" | "noise";

const ROLE_LABEL: Record<Role, string> = {
  policy: "Final policy", draft: "Draft", superseded: "Superseded", otherdrive: "Other drive", record: "Record",
  correction: "Correction", message: "Unofficial", other: "Other student", noise: "Noise",
};
const DECISION_LABEL = { eligible: "Eligible", ineligible: "Ineligible", insufficient_info: "Insufficient info" } as const;

function roleOf(d: DocExtraction | undefined, ignored: Map<string, string>): Role {
  if (!d) return "noise";
  const why = ignored.get(d.id);
  if (d.kind === "message") return "message";
  if (d.kind === "policy") {
    if (d.appliesToDrive === false) return "otherdrive";
    if (d.policy_status === "draft") return "draft";
    if (why) return "superseded";
    return "policy";
  }
  if (why) return "superseded";
  if (d.kind === "correction") return d.student ? "correction" : "noise";
  if (d.kind === "student_record") return d.student ? "record" : "other";
  return "noise";
}

function textOf(d: LabDoc): string {
  if (d.text) return d.text;
  return Object.entries(d).filter(([k]) => k !== "id" && k !== "text").map(([k, v]) => `${k}: ${String(v)}`).join(" · ");
}

async function judge(question: string, documents: LabDoc[], caseId: string): Promise<Response> {
  const r = await fetch("/api/context-war?explain=1", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ case_id: caseId, question, documents }),
  });
  return r.json();
}

export default function Workbench() {
  const [caseId, setCaseId] = useState(LAB_CASES[0].id);
  const preset = LAB_CASES.find((c) => c.id === caseId);
  const [question, setQuestion] = useState(LAB_CASES[0].question);
  const [docs, setDocs] = useState<LabDoc[]>(LAB_CASES[0].docs);
  const [raw, setRaw] = useState("");
  const [rawError, setRawError] = useState("");
  const [view, setView] = useState<"cards" | "json">("cards");
  const [res, setRes] = useState<Response | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [onlyRelevant, setOnlyRelevant] = useState(false);
  const [edited, setEdited] = useState(false);

  const run = useCallback(async (q: string, d: LabDoc[], id: string) => {
    setBusy(true);
    try {
      setRes(await judge(q, d, id));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let live = true;
    judge(LAB_CASES[0].question, LAB_CASES[0].docs, LAB_CASES[0].id).then((r) => { if (live) setRes(r); });
    return () => { live = false; };
  }, []);

  const choose = (id: string) => {
    const c = LAB_CASES.find((x) => x.id === id)!;
    setCaseId(id); setQuestion(c.question); setDocs(c.docs); setEdited(false); setView("cards"); setOpen(null);
    run(c.question, c.docs, c.id);
  };

  const openJson = () => {
    setRaw(JSON.stringify({ case_id: caseId, question, documents: docs }, null, 2));
    setRawError(""); setView("json");
  };
  const applyJson = () => {
    try {
      const b = JSON.parse(raw);
      const list: LabDoc[] = Array.isArray(b.documents)
        ? b.documents.map((d: unknown, i: number) => (typeof d === "string" ? { id: `D${i + 1}`, text: d } : (d as LabDoc)))
        : Object.entries(b.documents ?? {}).map(([id, v]) => (typeof v === "string" ? { id, text: v } : { id, ...(v as object) } as LabDoc));
      setQuestion(b.question ?? question); setDocs(list); setEdited(true); setView("cards"); setRawError("");
      run(b.question ?? question, list, b.case_id ?? "custom");
    } catch (e) { setRawError((e as Error).message); }
  };

  const ignored = useMemo(() => new Map((res?.trace.ignored ?? []).map((i) => [i.id, i.reason])), [res]);
  const byId = useMemo(() => new Map((res?.trace.docs ?? []).map((d) => [d.id, d])), [res]);
  const cited = new Set(res?.evidence ?? []);
  const score = preset && !edited && res ? scoreCase(res, preset.expected, docs.map((d) => d.id)) : null;

  const shown = docs
    .map((d) => ({ d, role: roleOf(byId.get(d.id), ignored) }))
    .filter(({ d, role }) => !onlyRelevant || cited.has(d.id) || !["noise", "other", "otherdrive"].includes(role));

  return (
    <div className="bench">
      <div className="panel">
        <div className="bench-top">
          <div className="presets" role="tablist" aria-label="Test packets">
            {LAB_CASES.map((c) => (
              <button key={c.id} className="chip" data-on={c.id === caseId && !edited} onClick={() => choose(c.id)}>{c.title}</button>
            ))}
          </div>
          {preset && !edited && <div className="attack"><b>Attack</b>{preset.attack}</div>}
          <form className="qrow" onSubmit={(e) => { e.preventDefault(); setEdited(true); run(question, docs, "custom"); }}>
            <input className="qinput" value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Question" />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Judging…" : "Judge packet"} <span aria-hidden>→</span></button>
          </form>
        </div>
        <div className="legend" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <span><i style={{ background: "var(--vermilion)" }} />cited</span>
            <span><i style={{ background: "var(--ink)" }} />final policy</span>
            <span><i style={{ background: "var(--green)" }} />official record</span>
            <span><i style={{ background: "#2c5fa8" }} />correction</span>
            <span><i style={{ background: "var(--ink-3)" }} />draft / superseded / noise</span>
          </div>
          <div className="tabs">
            <button className="tab" data-on={onlyRelevant} onClick={() => setOnlyRelevant((v) => !v)}>Hide noise</button>
            <button className="tab" data-on={view === "cards"} onClick={() => setView("cards")}>Records ({docs.length})</button>
            <button className="tab" data-on={view === "json"} onClick={openJson}>Edit JSON</button>
          </div>
        </div>
        {view === "cards" ? (
          <div className="docs">
            {shown.map(({ d, role }, i) => {
              const ex = byId.get(d.id);
              const note = ignored.get(d.id) ?? ex?.notes?.[0];
              return (
                <button key={d.id} className="doc" data-role={role} data-cited={cited.has(d.id)} data-open={open === d.id}
                  style={{ animationDelay: `${i * 12}ms` }} onClick={() => setOpen(open === d.id ? null : d.id)}>
                  {cited.has(d.id) && <span className="cite">CITED</span>}
                  <div className="doc-head">
                    <span className="doc-id">{d.id}</span>
                    <span className={`badge role-${role}`}>{ROLE_LABEL[role]}</span>
                  </div>
                  <div className="doc-text">{textOf(d)}</div>
                  {note && role !== "noise" && <div className="why">{note}</div>}
                </button>
              );
            })}
          </div>
        ) : (
          <div>
            <textarea className="raw" value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} aria-label="Packet JSON" />
            <div style={{ display: "flex", gap: 10, padding: 14, alignItems: "center" }}>
              <button className="btn dark" style={{ padding: "10px 16px" }} onClick={applyJson}>Run this JSON</button>
              <span className="why" style={{ color: rawError ? "var(--vermilion)" : undefined }}>{rawError || "Paste any packet: array of {id, text} or an {id: text} map."}</span>
            </div>
          </div>
        )}
      </div>

      <aside className="panel verdict" aria-live="polite">
        <div className="verdict-top">
          <div className="eyebrow">Verdict {res?.trace.student ? `· ${res.trace.student} → ${res.trace.drive}` : ""}</div>
          {res ? (
            <>
              <div className="verdict-word" data-d={res.decision}>{DECISION_LABEL[res.decision]}</div>
              <p className="summary">{res.trace.summary}</p>
              <div className="ev">{res.evidence.map((id) => <span key={id}>{id}</span>)}</div>
            </>
          ) : <div className="skeleton" style={{ marginTop: 14 }} />}
        </div>

        {score !== null && preset && (
          <div className="vblock">
            <div className="score">
              <h4 className="eyebrow">Official formula</h4>
              <b>{score}<span style={{ fontSize: 18, color: "var(--ink-3)" }}>/100</span></b>
            </div>
            <div className="bar"><i style={{ width: `${score}%` }} /></div>
            <div className="meta" style={{ marginTop: 8 }}>
              <span>expected {DECISION_LABEL[preset.expected.decision].toLowerCase()} · {preset.expected.evidence.join(", ")}</span>
            </div>
          </div>
        )}

        {res && res.trace.checks.length > 0 && (
          <div className="vblock">
            <h4 className="eyebrow">Proof — each rule against the record</h4>
            {res.trace.checks.map((c) => (
              <div className="check" key={c.attribute + c.policyId}>
                <span className={`mark ${c.status}`}>{c.status === "pass" ? "✓" : c.status === "fail" ? "✕" : "?"}</span>
                <div>{c.rule}<small>{c.status === "pass" || c.status === "fail" ? `record says ${c.value}` : c.status === "conflict" ? "official records disagree" : "no official record"}</small></div>
                <div className="ids">{c.policyId}{c.factIds.length ? ` · ${c.factIds.join(", ")}` : ""}</div>
              </div>
            ))}
          </div>
        )}

        {res && res.trace.ignored.length > 0 && (
          <div className="vblock">
            <h4 className="eyebrow">Read, then set aside</h4>
            <div className="ignored">
              {res.trace.ignored.slice(0, 8).map((i) => <div key={i.id}><code>{i.id}</code>{i.reason}</div>)}
            </div>
          </div>
        )}

        {res && (
          <div className="vblock">
            <h4 className="eyebrow">API response</h4>
            <div className="json">{JSON.stringify({ decision: res.decision, evidence: res.evidence }, null, 2)}</div>
            <div className="meta" style={{ marginTop: 10 }}>
              <span>engine {res.trace.ms} ms · 0 API keys</span>
              <span>deterministic</span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
