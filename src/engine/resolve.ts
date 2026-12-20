import type { AgentResult, CheckTrace, Criterion, DocExtraction, Extraction, Fact } from "./types";

/**
 * The judge. Pure function over the structured packet:
 *  1. Only official documents count; messages never decide anything.
 *  2. Anything an official document supersedes is dropped; final policy beats draft.
 *  3. Among records: correction (3) > record (2) > provisional (1). Same rank + different values = conflict.
 *  4. A proven failed criterion -> ineligible, cite policy + that one fact.
 *  5. All criteria proven -> eligible, cite policies + fact docs.
 *  6. Otherwise insufficient_info, cite policy + conflicting docs.
 */

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function asBool(v: Fact["value"]): boolean | null {
  if (v.bool !== null) return v.bool;
  const t = norm(v.text);
  if (["yes", "true", "y"].includes(t)) return true;
  if (["no", "false", "n", "none", "nil"].includes(t)) return false;
  return null;
}
function asNumber(v: Fact["value"]): number | null {
  if (v.number !== null && Number.isFinite(v.number)) return v.number;
  const m = v.text.match(/-?\d+(\.\d+)?/);
  if (m) return parseFloat(m[0]);
  if (asBool(v) === false) return 0;
  return null;
}
const sameValue = (a: Fact["value"], b: Fact["value"]) => {
  const na = asNumber(a), nb = asNumber(b);
  if (na !== null && nb !== null) return na === nb;
  const ba = asBool(a), bb = asBool(b);
  if (ba !== null && bb !== null) return ba === bb;
  return norm(a.text) === norm(b.text);
};

export function evaluate(c: Criterion, v: Fact["value"]): boolean | null {
  switch (c.operator) {
    case ">=": case ">": case "<=": case "<": {
      const want = c.value.number ?? asNumber(c.value);
      const have = asNumber(v);
      if (want === null || have === null) return null;
      return c.operator === ">=" ? have >= want : c.operator === ">" ? have > want : c.operator === "<=" ? have <= want : have < want;
    }
    case "==": case "!=": {
      let eq: boolean | null;
      if (c.value.bool !== null) { const b = asBool(v); eq = b === null ? null : b === c.value.bool; }
      else if (c.value.number !== null) { const n = asNumber(v); eq = n === null ? null : n === c.value.number; }
      else eq = norm(v.text) === norm(c.value.text);
      if (eq === null) return null;
      return c.operator === "==" ? eq : !eq;
    }
    case "in": case "not_in": {
      const list = (c.values.length ? c.values : c.value.text.split(/[,/]| or | and /)).map(norm).filter(Boolean);
      if (!list.length) return null;
      const has = list.includes(norm(v.text));
      return c.operator === "in" ? has : !has;
    }
  }
}

export const describeRule = (c: Criterion) => {
  const op = { ">=": "≥", ">": ">", "<=": "≤", "<": "<", "==": "=", "!=": "≠", in: "in", not_in: "not in" }[c.operator];
  const v = c.values.length ? `[${c.values.join(", ")}]` : c.value.bool !== null ? (c.value.bool ? "yes" : "no") : c.value.text;
  return `${c.attribute.replace(/_/g, " ")} ${op} ${v}`;
};

// ---------- policy ----------
interface Rule { criterion: Criterion; docId: string }
type RuleSet = { kind: "ok"; rules: Rule[] } | { kind: "none" | "conflict"; evidence: string[]; why: string };

function resolvePolicy(docs: DocExtraction[], superseded: Set<string>): RuleSet {
  const all = docs.filter((d) => d.kind === "policy" && d.authority === "official" && d.appliesToDrive !== false && !superseded.has(d.id));
  const finals = all.filter((d) => d.policy_status !== "draft" && d.criteria.length);
  if (!finals.length) {
    const drafts = all.filter((d) => d.policy_status === "draft");
    return { kind: "none", evidence: drafts.slice(0, 1).map((d) => d.id), why: drafts.length ? "only a draft policy exists; drafts are not binding" : "no final policy for this drive" };
  }
  // A corrigendum that changes one rule keeps the superseded policy's other rules in force.
  const covered = new Set(finals.flatMap((d) => d.criteria.map((c) => norm(c.attribute))));
  for (const old of docs) {
    if (old.kind !== "policy" || old.policy_status === "draft" || old.appliesToDrive === false || !superseded.has(old.id)) continue;
    if (!finals.some((f) => f.supersedes.includes(old.id))) continue;
    const leftover = old.criteria.filter((c) => !covered.has(norm(c.attribute)));
    if (leftover.length) finals.push({ ...old, criteria: leftover });
  }
  const byAttr = new Map<string, { doc: DocExtraction; crits: Criterion[] }[]>();
  for (const doc of finals) {
    const local = new Map<string, Criterion[]>();
    for (const c of doc.criteria) local.set(norm(c.attribute), [...(local.get(norm(c.attribute)) ?? []), c]);
    for (const [k, crits] of local) byAttr.set(k, [...(byAttr.get(k) ?? []), { doc, crits }]);
  }
  const key = (g: { crits: Criterion[] }) => JSON.stringify(g.crits.map((c) => [c.operator, c.value.number ?? norm(c.value.text), c.value.bool, [...c.values].map(norm).sort()]));
  const rules: Rule[] = [];
  for (const groups of byAttr.values()) {
    let pick = groups;
    if (new Set(pick.map(key)).size === 1) pick = [pick[0]];
    else {
      const narrow = (f: (g: (typeof groups)[0]) => boolean) => { const n = pick.filter(f); if (n.length && n.length < pick.length) pick = n; };
      narrow((g) => g.doc.drive !== null); // drive-specific beats general
      if (new Set(pick.map(key)).size > 1 && pick.every((g) => g.doc.date)) {
        const latest = [...pick].sort((a, b) => (a.doc.date! < b.doc.date! ? 1 : -1));
        if (latest[0].doc.date !== latest[1].doc.date) pick = [latest[0]];
      }
      if (new Set(pick.map(key)).size > 1) narrow((g) => !!g.doc.revised); // "revised policy" beats the original
      if (new Set(pick.map(key)).size === 1) pick = [pick[0]];
      if (pick.length > 1) return { kind: "conflict", evidence: pick.slice(0, 5).map((g) => g.doc.id), why: "two final policies of equal authority disagree" };
    }
    for (const c of pick[0].crits) rules.push({ criterion: c, docId: pick[0].doc.id });
  }
  return { kind: "ok", rules };
}

// ---------- facts ----------
type FactState =
  | { kind: "known"; value: Fact["value"]; docId: string }
  | { kind: "missing" }
  | { kind: "conflict"; docIds: string[]; values: Fact["value"][] };

function resolveFact(attribute: string, docs: DocExtraction[], superseded: Set<string>): FactState {
  const cands: { value: Fact["value"]; doc: DocExtraction }[] = [];
  for (const doc of docs) {
    if (doc.authority !== "official" || doc.kind === "message" || doc.kind === "policy" || superseded.has(doc.id) || !doc.student) continue;
    for (const f of doc.facts) if (norm(f.attribute) === norm(attribute)) cands.push({ value: f.value, doc });
  }
  // "no active backlogs" is implied by "no backlog history".
  if (!cands.length && attribute === "active_backlogs") {
    for (const doc of docs) {
      if (doc.authority !== "official" || doc.kind === "message" || doc.kind === "policy" || superseded.has(doc.id) || !doc.student) continue;
      for (const f of doc.facts) if (f.attribute === "backlog_history" && f.value.number === 0) cands.push({ value: f.value, doc });
    }
  }
  if (!cands.length) return { kind: "missing" };
  const top = Math.max(...cands.map((c) => c.doc.rank ?? 2));
  let pool = cands.filter((c) => (c.doc.rank ?? 2) === top);
  if (pool.length > 1 && !pool.every((c) => sameValue(c.value, pool[0].value)) && pool.every((c) => c.doc.date)) {
    const sorted = [...pool].sort((a, b) => (a.doc.date! < b.doc.date! ? 1 : -1));
    if (sorted[0].doc.date !== sorted[1].doc.date && top === 3) pool = [sorted[0]]; // the latest correction wins
  }
  const first = pool[0];
  if (pool.every((c) => sameValue(c.value, first.value))) return { kind: "known", value: first.value, docId: first.doc.id };
  return { kind: "conflict", docIds: [...new Set(pool.map((c) => c.doc.id))], values: pool.map((c) => c.value) };
}

// ---------- decision ----------
const uniq = (ids: string[]) => [...new Set(ids)];

export interface Resolution extends AgentResult {
  summary: string;
  checks: CheckTrace[];
  superseded: string[];
}

export function decide(ex: Extraction, validIds: Set<string>, fallbackId: string): Resolution {
  const docs = ex.documents.filter((d) => validIds.has(d.id));
  const superseded = new Set<string>();
  // Only corrections and final policies can replace other documents.
  for (const d of docs) if (d.authority === "official" && (d.kind === "correction" || (d.kind === "policy" && d.policy_status !== "draft"))) for (const s of d.supersedes) if (s !== d.id && validIds.has(s)) superseded.add(s);
  // A final policy for the drive replaces its drafts even when it doesn't name them.
  if (docs.some((d) => d.kind === "policy" && d.policy_status === "final" && d.appliesToDrive !== false && d.criteria.length && !superseded.has(d.id)))
    for (const d of docs) if (d.kind === "policy" && d.policy_status === "draft") superseded.add(d.id);

  const base = { superseded: [...superseded] };
  const policy = resolvePolicy(docs, superseded);
  if (policy.kind !== "ok") {
    return { ...base, decision: "insufficient_info", evidence: policy.evidence.length ? policy.evidence : [fallbackId], summary: `Insufficient information: ${policy.why}.`, checks: [] };
  }

  const checks: CheckTrace[] = [];
  const evals = policy.rules.map((rule) => {
    let state = resolveFact(rule.criterion.attribute, docs, superseded);
    // Organisers' FAQ: if conflicting records lead to the same outcome (both pass or both fail),
    // the conflict doesn't matter. Decide, and cite the policy plus either record.
    if (state.kind === "conflict") {
      const outcomes = state.values.map((v) => evaluate(rule.criterion, v));
      if (outcomes.every((o) => o !== null && o === outcomes[0])) state = { kind: "known", value: state.values[0], docId: state.docIds[0] };
    }
    const pass = state.kind === "known" ? evaluate(rule.criterion, state.value) : null;
    checks.push({
      attribute: rule.criterion.attribute,
      rule: describeRule(rule.criterion),
      policyId: rule.docId,
      status: state.kind === "known" ? (pass === null ? "uncomparable" : pass ? "pass" : "fail") : state.kind,
      value: state.kind === "known" ? state.value.text : undefined,
      factIds: state.kind === "known" ? [state.docId] : state.kind === "conflict" ? state.docIds : [],
    });
    return { rule, state, pass };
  });

  // Organisers' FAQ: when a deciding clause comes from an amendment, cite the amended policy too.
  const withOriginal = (policyId: string) => {
    const p = docs.find((d) => d.id === policyId);
    // Only a partial amendment (the original keeps other rules in force) counts; a full restatement replaces it outright.
    const covered = new Set((p?.criteria ?? []).map((c) => norm(c.attribute)));
    const originals = (p?.supersedes ?? []).filter((id) => docs.some((d) => d.id === id && d.kind === "policy" && d.policy_status === "final"
      && d.criteria.some((c) => !covered.has(norm(c.attribute)))));
    return [...originals, policyId];
  };
  const fails = evals.filter((e) => e.pass === false);
  if (fails.length) {
    const f = fails[0] as (typeof fails)[0] & { state: { docId: string; value: Fact["value"] } };
    return { ...base, decision: "ineligible", evidence: uniq([...withOriginal(f.rule.docId), f.state.docId]).slice(0, 5), checks,
      summary: `Ineligible: ${describeRule(f.rule.criterion)} is required (${f.rule.docId}) but the record shows ${f.state.value.text} (${f.state.docId}).` };
  }
  const unknown = evals.filter((e) => e.pass === null);
  if (!unknown.length) {
    const ids = uniq([...evals.flatMap((e) => withOriginal(e.rule.docId)), ...evals.map((e) => (e.state as { docId: string }).docId)]);
    return { ...base, decision: "eligible", evidence: ids.slice(0, 5), checks, summary: `Eligible: all ${evals.length} criteria are proven by official records.` };
  }
  const u = unknown.find((e) => e.state.kind === "conflict") ?? unknown[0];
  // Missing: also cite official records that show the gap ("result pending"), per the brief.
  const gapDocs = u.state.kind === "missing"
    ? docs.filter((d) => d.authority === "official" && d.kind !== "message" && d.kind !== "policy" && d.student && !superseded.has(d.id) && (d.gaps ?? []).map(norm).includes(norm(u.rule.criterion.attribute))).map((d) => d.id).slice(0, 1)
    : [];
  const extra = u.state.kind === "conflict" ? u.state.docIds : u.state.kind === "known" ? [u.state.docId] : gapDocs;
  const why = u.state.kind === "conflict" ? `official records of equal authority disagree on ${u.rule.criterion.attribute.replace(/_/g, " ")}` : `no official record shows ${u.rule.criterion.attribute.replace(/_/g, " ")}`;
  return { ...base, decision: "insufficient_info", evidence: uniq([...withOriginal(u.rule.docId), ...extra]).slice(0, 5), checks, summary: `Insufficient information: ${why}.` };
}
