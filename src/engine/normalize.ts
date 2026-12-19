import type { InputDoc } from "./types";

/**
 * The organisers did not publish exact field names, so accept every reasonable shape:
 *  { case_id | caseId | id, question | query | prompt, documents | docs | records | packet }
 *  documents: array of objects or strings, or a map { "D1": "text" | {...} }
 *  each document: id | doc_id | document_id | docId | key | name, plus any other fields.
 */
export interface ParsedCase {
  caseId: string;
  question: string;
  docs: InputDoc[];
  hints: { student?: string; drive?: string };
}

export class InputError extends Error {}

const MAX_DOCS = 500;
const MAX_CHARS = 2_000_000;
const ID_KEYS = ["id", "doc_id", "document_id", "docId", "documentId", "record_id", "recordId", "key", "ref"];
const SKIP_FLAT = new Set(ID_KEYS);

function pick(o: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
}

/** Turns { title, type, source, text, cgpa: 7.2 } into readable "Title. type: ..." text so one parser handles both shapes. */
export function flatten(raw: Record<string, unknown>): string {
  const lines: string[] = [];
  const walk = (v: unknown, key: string) => {
    if (v === null || v === undefined) return;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      const s = String(v).trim();
      if (!s) return;
      const prose = ["text", "content", "body", "message", "description", "details", "summary", "note", "notes", "title", "subject", "heading"];
      lines.push(prose.includes(key.toLowerCase()) || !key ? s : `${key.replace(/_/g, " ")}: ${s}`);
    } else if (Array.isArray(v)) {
      v.forEach((x) => walk(x, key));
    } else if (typeof v === "object") {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, k);
    }
  };
  for (const [k, v] of Object.entries(raw)) if (!SKIP_FLAT.has(k)) walk(v, k);
  return lines.join("\n");
}

export function parseCase(body: unknown): ParsedCase {
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { throw new InputError("body must be JSON"); }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new InputError("body must be a JSON object");
  const b = body as Record<string, unknown>;
  if (JSON.stringify(b).length > MAX_CHARS) throw new InputError("body too large");

  const caseId = String(pick(b, ["case_id", "caseId", "case", "id"]) ?? "");
  const question = pick(b, ["question", "query", "prompt", "q", "task"]);
  if (typeof question !== "string" || !question.trim()) throw new InputError("question is required");

  const rawDocs = pick(b, ["documents", "docs", "records", "packet", "context", "files", "items"]);
  let entries: { id: unknown; raw: Record<string, unknown> }[] = [];
  if (Array.isArray(rawDocs)) {
    entries = rawDocs.map((d, i) => {
      if (typeof d === "string") return { id: `D${i + 1}`, raw: { text: d } };
      if (!d || typeof d !== "object") throw new InputError(`documents[${i}] must be an object`);
      const o = d as Record<string, unknown>;
      return { id: pick(o, ID_KEYS), raw: o };
    });
  } else if (rawDocs && typeof rawDocs === "object") {
    entries = Object.entries(rawDocs as Record<string, unknown>).map(([id, v]) => ({
      id,
      raw: typeof v === "string" ? { text: v } : { ...(v as Record<string, unknown>) },
    }));
  } else throw new InputError("documents are required");

  if (!entries.length) throw new InputError("documents must not be empty");
  if (entries.length > MAX_DOCS) throw new InputError("too many documents");

  const seen = new Set<string>();
  const docs: InputDoc[] = entries.map((e, i) => {
    if (typeof e.id !== "string" && typeof e.id !== "number") throw new InputError(`documents[${i}] has no id`);
    const id = String(e.id).trim();
    if (!id) throw new InputError(`documents[${i}] has an empty id`);
    if (seen.has(id)) throw new InputError(`duplicate document id ${id}`);
    seen.add(id);
    return { id, raw: e.raw, text: flatten(e.raw) };
  });

  const hint = (keys: string[]) => {
    const v = pick(b, keys);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  return {
    caseId,
    question: question.trim(),
    docs,
    hints: { student: hint(["student", "student_name", "candidate", "name"]), drive: hint(["drive", "company", "employer", "recruiter"]) },
  };
}
