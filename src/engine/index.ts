import { parseCase } from "./normalize";
import { extract } from "./parse";
import { decide } from "./resolve";
import type { AgentResult, Trace } from "./types";

export { InputError } from "./normalize";

/** Guarantees a valid response: 1-5 distinct IDs that exist in the packet, and a known decision. */
export function sanitize(r: AgentResult, ids: string[]): AgentResult {
  const valid = new Set(ids);
  const evidence = [...new Set(r.evidence.filter((id) => valid.has(id)))].slice(0, 5);
  if (!evidence.length) evidence.push(ids[0]);
  const decision = (["eligible", "ineligible", "insufficient_info"] as const).includes(r.decision) ? r.decision : "insufficient_info";
  return { decision, evidence };
}

export function runCase(body: unknown): { result: AgentResult; trace: Trace } {
  const t0 = performance.now();
  const c = parseCase(body); // throws InputError on bad input
  const ids = c.docs.map((d) => d.id);
  let result: AgentResult;
  let trace: Trace;
  try {
    const ex = extract(c.question, c.docs, c.hints);
    const r = decide(ex, new Set(ids), ids[0]);
    result = sanitize(r, ids);
    const sup = new Set(r.superseded);
    const ignored = ex.documents
      .filter((d) => d.authority === "unofficial" || sup.has(d.id) || (d.kind === "policy" && d.appliesToDrive === false))
      .map((d) => ({ id: d.id, reason: d.authority === "unofficial" ? "unofficial message" : sup.has(d.id) ? (d.kind === "policy" ? "superseded / draft policy" : "superseded record") : "policy for another drive" }));
    trace = { student: ex.target_student, drive: ex.target_drive, summary: r.summary, checks: r.checks, ignored, docs: ex.documents, ms: 0 };
  } catch (err) {
    // Never return an invalid response, even if a parser rule throws on odd input.
    result = sanitize({ decision: "insufficient_info", evidence: [] }, ids);
    trace = { student: "", drive: "", summary: `Engine error: ${(err as Error).message}`, checks: [], ignored: [], docs: [], ms: 0 };
  }
  trace.ms = Math.round((performance.now() - t0) * 100) / 100;
  return { result, trace };
}
