import {
  ACTIVE, BACKLOG, CASUAL, CGPA, CORRECTION_WORDS, COUNT, DRAFT_WORDS, FINAL_WORDS, GENERAL_POLICY, MESSAGE_TYPE,
  OFFICIAL_SOURCE, POLICY_WORDS, PROVISIONAL_WORDS, REVISED_WORDS, STOP_NAMES, SUPERSEDE_VERBS, findBranches, toCount,
} from "./lexicon";
import type { Criterion, DocExtraction, DocKind, Extraction, Fact, InputDoc, Value } from "./types";

/**
 * Keyless, deterministic reader. Turns each free-text (or structured) record into the
 * same structured shape an LLM would produce, using auditable rules. No network calls.
 */

const num = (n: number, text = String(n)): Value => ({ text, number: n, bool: null });
const bool = (b: boolean): Value => ({ text: b ? "yes" : "no", number: null, bool: b });
const str = (s: string): Value => ({ text: s, number: null, bool: null });
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lower = (s: string) => s.toLowerCase();

/** Split into sentences without breaking decimals like 7.2 or abbreviations like B.Tech. */
export function sentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.;!?])\s+(?=[A-Z0-9"'(])|(?<=[;])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function field(raw: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(raw)) if (keys.includes(k.toLowerCase())) {
    const v = raw[k];
    if (typeof v === "string" || typeof v === "number") return String(v);
  }
  return "";
}

// ---------------- dates ----------------
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");
export function parseDate(s: string): string | null {
  let m = s.match(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)\b/); // Indian DD/MM/YYYY
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(20\d\d)\b/i);
  if (m) return `${m[3]}-${pad(MONTHS.indexOf(lower(m[2])) + 1)}-${pad(+m[1])}`;
  m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i);
  if (m) return `${m[3]}-${pad(MONTHS.indexOf(lower(m[1])) + 1)}-${pad(+m[2])}`;
  return null;
}

// ---------------- question ----------------
const isName = (w: string) => /^[A-Z][a-zA-Z.'-]+$/.test(w) && !STOP_NAMES.has(lower(w.replace(/['’]s$/, "")));

export function parseQuestion(q: string, docs: InputDoc[], hints: { student?: string; drive?: string }) {
  // "does asha verma qualify for nexa?" — restore capitals for words the packet writes as proper nouns.
  if (!/[A-Z]/.test(q.slice(1))) {
    const proper = new Set<string>();
    for (const d of docs) for (const m of d.text.matchAll(/(?<![.!?]\s)\b([A-Z][a-z]{1,})\b/g)) proper.add(m[1]);
    q = q.replace(/\b([a-z][a-z]+)\b/g, (w) => {
      const cap = w[0].toUpperCase() + w.slice(1);
      return proper.has(cap) && !STOP_NAMES.has(w) ? cap : w;
    });
  }
  let student = hints.student ?? "";
  let drive = hints.drive ?? "";
  if (!drive) {
    const m = q.match(/\b(?:for|to|in|into|at|with|by)\s+(?:the\s+)?([A-Z][\w&.\-]*(?:\s+[A-Z][\w&.\-]*){0,3}?)(?:['’]s)?\s*(?:campus\s+|placement\s+|recruitment\s+|hiring\s+)?(?:drive|placement|recruitment|hiring|interview|role|position|job|opening|internship|process|test|offer|\?|$|,|\.)/);
    if (m && !m[1].split(/\s+/).every((w) => STOP_NAMES.has(lower(w)))) drive = m[1].split(/\s+/).filter((w) => !STOP_NAMES.has(lower(w))).join(" ");
  }
  if (!student) {
    const m =
      q.match(/\b(?:[Ii]s|[Dd]oes|[Cc]an|[Cc]ould|[Ww]ill|[Ww]ould|[Ss]hould|[Hh]as|[Dd]id|[Mm]ay|[Ww]as)\s+(?:the\s+)?(?:[Ss]tudent\s+|[Cc]andidate\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/) ??
      q.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)['’]s\s+(?:eligibility|candidature|application)/) ??
      q.match(/\b(?:student|candidate)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    if (m) student = m[1].split(/\s+/).filter((w) => isName(w) && lower(w) !== lower(drive)).join(" ");
  }
  if (!student || !drive) {
    // Fallback: capitalised words in the question, ranked by where they appear in the packet.
    const words = [...new Set((q.match(/\b[A-Z][a-zA-Z&.\-]+\b/g) ?? []).filter(isName))];
    const policyish = docs.filter((d) => POLICY_WORDS.test(d.text)).map((d) => d.text).join("\n");
    const all = docs.map((d) => d.text).join("\n");
    const count = (w: string, t: string) => (t.match(new RegExp(`\\b${esc(w)}\\b`, "gi")) ?? []).length;
    const scored = words.map((w) => ({ w, p: count(w, policyish), a: count(w, all) }));
    if (!drive) drive = scored.filter((s) => lower(s.w) !== lower(student)).sort((a, b) => b.p / (b.a || 1) - a.p / (a.a || 1) || b.p - a.p)[0]?.w ?? "";
    if (!student) student = scored.filter((s) => lower(s.w) !== lower(drive)).sort((a, b) => b.a - b.p - (a.a - a.p))[0]?.w ?? "";
  }
  drive = drive.replace(/['’]s$/, "").replace(/[^\w&)]+$/, "").trim();
  // Fallbacks may find only "Asha": extend to "Asha Verma" when the question has the surname.
  if (student && !/\s/.test(student)) {
    const m = q.match(new RegExp(`\\b${esc(student)}\\s+([A-Z][a-z]+)\\b`));
    if (m && isName(m[1]) && !nameTokens(drive).map(lower).includes(lower(m[1]))) student = `${student} ${m[1]}`;
  }
  return { student: student.trim(), drive };
}

// ---------------- student matching ----------------
function nameTokens(name: string): string[] {
  return name.split(/\s+/).filter((w) => w.length >= 2 && !STOP_NAMES.has(lower(w)));
}
function mentions(text: string, token: string): boolean {
  return !!token && new RegExp(`(?<![\\w])${esc(token)}(?![\\w])`, "i").test(text);
}
const ALIAS_RE = /\b(?:roll\s*(?:no\.?|number|#)?|reg(?:istration)?\.?\s*(?:no\.?|number|#)|enrol(?:l)?ment\s*(?:no\.?|number|#)?|student\s*(?:id|no\.?|number|#)|usn|prn|admission\s*(?:no\.?|number))\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-/]{2,})/gi;

/** Other people named in the packet, so a shared backlog report doesn't leak Ravi's facts onto Asha. */
function otherNames(docs: InputDoc[], student: string, drive: string): Set<string> {
  const out = new Set<string>();
  const mine = new Set(nameTokens(student).map(lower));
  const driveT = new Set(nameTokens(drive).map(lower));
  const pats = [
    /\b(?:student|name|candidate)\s*[:\-–]?\s*([A-Z][a-z]{2,})/g,
    /\b([A-Z][a-z]{2,})(?:\s+[A-Z][a-z]+)?(?:['’]s)?\s+(?:has|have|had|is|was|scored|holds|cgpa|gpa|got|secured|cleared|registered|\(|:|–|-)/g,
    /\b([A-Z][a-z]{2,})\s+[A-Z][a-z]+\s*(?:\(|,|:|–)/g,
  ];
  for (const d of docs) for (const re of pats) for (const m of d.text.matchAll(re)) {
    const w = lower(m[1]);
    if (!STOP_NAMES.has(w) && !mine.has(w) && !driveT.has(w)) out.add(m[1]);
  }
  return out;
}

/**
 * Is the target named here? With a full name, "Asha Rao" is NOT "Asha Verma":
 * a first-name hit followed by a different capitalised surname is someone else.
 */
export function namesTarget(s: string, tokens: string[]): boolean {
  if (!tokens.length) return false;
  if (tokens.length === 1) return mentions(s, tokens[0]);
  const rest = tokens.slice(1).map(lower);
  const re = new RegExp(`(?<![\\w])${esc(tokens[0])}(?![\\w])(?:\\s+([A-Z][a-z]+))?`, "gi");
  for (const m of s.matchAll(re)) {
    const next = m[1];
    if (!next || rest.includes(lower(next)) || STOP_NAMES.has(lower(next))) return true;
  }
  return rest.some((r) => r.length > 2 && mentions(s, `${tokens[0]} ${r}`));
}

/** Sentences of a document that are about the target student (handles multi-student reports). */
function studentSegment(text: string, targetTokens: string[], aliases: string[], others: Set<string>): string | null {
  const hitT = (s: string) => namesTarget(s, targetTokens) || aliases.some((a) => mentions(s, a));
  if (!hitT(text)) return null;
  const otherIn = (s: string) => [...others].some((o) => mentions(s, o));
  if (![...others].some((o) => mentions(text, o))) return text;
  const out: string[] = [];
  let active: boolean | null = null;
  for (const s of sentences(text)) {
    if (hitT(s) && !otherIn(s)) active = true;
    else if (otherIn(s) && !hitT(s)) active = false;
    else if (hitT(s) && otherIn(s)) {
      // "Asha – 0, Ravi – 2": keep only the clause that names Asha.
      const clauses = s.split(/[,;]|\band\b/).filter((c) => hitT(c));
      out.push(clauses.join(", "));
      active = false;
      continue;
    }
    if (active !== false) out.push(s);
  }
  return out.join(" ") || null;
}

// ---------------- facts ----------------
const CHANGE_TO = String.raw`(?:from\s+[\w.]+\s+)?(?:to|now|is now|revised to|corrected to|updated to|changed to|amended to|should read|should be|reads|read as|=)`;

function pickNumberAfter(window: string, max: number): number | null {
  const ft = window.match(/from\s+(\d{1,3}(?:\.\d{1,3})?)\s*(?:\/\s*10\s*)?to\s+(\d{1,3}(?:\.\d{1,3})?)/i);
  if (ft) return parseFloat(ft[2]);
  const to = window.match(new RegExp(`${CHANGE_TO}\\s*:?\\s*(\\d{1,3}(?:\\.\\d{1,3})?)`, "i"));
  if (to && parseFloat(to[1]) <= max) return parseFloat(to[1]);
  for (const m of window.matchAll(/(?<![A-Za-z\d.])(\d{1,3}(?:\.\d{1,3})?)(?![A-Za-z\d])/g)) {
    const v = parseFloat(m[1]);
    if (v <= max && !/^20\d\d$/.test(m[1])) return v;
  }
  return null;
}

function cgpaFact(seg: string): Fact | null {
  for (const s of sentences(seg)) {
    const re = new RegExp(CGPA, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 70);
      const before = s.slice(Math.max(0, m.index - 16), m.index);
      const pre = before.match(/(\d{1,2}(?:\.\d{1,3})?)\s*(?:\/\s*10(?:\.0)?)?\s*$/);
      const v = pickNumberAfter(after, 10) ?? (pre ? parseFloat(pre[1]) : null);
      if (v !== null && v <= 10) return { attribute: "cgpa", value: num(v), quote: s };
    }
  }
  // "scored 7.45/10" / "7.45 out of 10" with no CGPA word.
  const ten = seg.match(/(?<![\d.])(\d{1,2}(?:\.\d{1,3})?)\s*(?:\/|out of)\s*10(?:\.0+)?(?!\d|\.\d|%)/i);
  if (ten && !new RegExp(CGPA, "i").test(seg) && parseFloat(ten[1]) <= 10) return { attribute: "cgpa", value: num(parseFloat(ten[1])), quote: seg };
  // "CGPA was entered incorrectly; it is corrected from 7.2 to 6.8" — the value sits in the next clause.
  const m = new RegExp(CGPA, "i").exec(seg);
  if (m) {
    const after = seg.slice(m.index + m[0].length, m.index + m[0].length + 110);
    if (!new RegExp(`${BACKLOG}|%|attendance`, "i").test(after.split(/(\d)/)[0])) {
      const v = pickNumberAfter(after, 10);
      if (v !== null) return { attribute: "cgpa", value: num(v), quote: seg.slice(m.index, m.index + m[0].length + 110) };
    }
  }
  return null;
}

function backlogFacts(seg: string): Fact[] {
  const out: Fact[] = [];
  for (const s of sentences(seg)) {
    const t = lower(s);
    if (!new RegExp(BACKLOG).test(t)) continue;
    let n: number | null = null;
    let hist: number | null = null;
    let m: RegExpMatchArray | null;
    if ((m = t.match(new RegExp(`${BACKLOG}[^.]{0,50}?from\\s+${COUNT}\\s+to\\s+${COUNT}`)))) n = toCount(m[2]);
    else if ((m = t.match(new RegExp(`${ACTIVE}\\s+${BACKLOG}\\s*(?:count)?(?:\\s*(?::|=|-|–|is|are|stands? at|of|now|currently|presently|reduced to|down to))*\\s*${COUNT}\\b`)))) n = toCount(m[1]);
    else if ((m = t.match(new RegExp(`\\b${COUNT}\\s+(?:${ACTIVE}\\s+)+${BACKLOG}`)))) n = toCount(m[1]);
    else if ((m = t.match(new RegExp(`\\b(?:no|zero|nil|none|0|without(?: any)?|free of)\\s+(?:${ACTIVE}\\s+)?${BACKLOG}`)))) n = 0;
    else if ((m = t.match(new RegExp(`${BACKLOG}\\s*(?:count|status)?\\s*[:=–-]?\\s*${COUNT}\\b(?!\\s*(?:sem|year|%))`)))) n = toCount(m[1]);
    else if (new RegExp(`(?:all|every)\\s+(?:\\w+\\s+)?${BACKLOG}\\s+(?:have\\s+been\\s+|has\\s+been\\s+|were\\s+|are\\s+|now\\s+)?(?:cleared|resolved|passed|cleared off|closed)`).test(t) ||
      new RegExp(`${BACKLOG}\\s+(?:\\w+\\s+){0,4}(?:has been|have been|was|were|is|are|now|since|got)?\\s*(?:cleared|resolved|passed|closed)`).test(t) ||
      new RegExp(`\\b(?:cleared|passed|resolved|cleared off)\\s+(?:all\\s+)?(?:her|his|their|the|its|both|all)?\\s*(?:\\w+\\s+)?${BACKLOG}`).test(t)) {
      n = 0;
      const h = t.match(new RegExp(`\\b${COUNT}\\s+${BACKLOG}`));
      hist = h ? toCount(h[1]) : 1;
    } else if ((m = t.match(new RegExp(`\\b${COUNT}\\s+${BACKLOG}`)))) n = toCount(m[1]);
    else if (new RegExp(`(?:has|have|with|carries|carrying)\\s+(?:an?|one)\\s+(?:${ACTIVE}\\s+)?(?:backlog|arrear|kt)`).test(t)) n = 1;
    else if (new RegExp(`${BACKLOG}\\s+in\\s+[\\w\\s&-]{2,40}?\\s+(?:pending|active|not (?:yet )?cleared|uncleared|outstanding)`).test(t)) n = 1;
    if (/histor/.test(t) && n !== null && !new RegExp(ACTIVE).test(t)) {
      out.push({ attribute: "backlog_history", value: num(n), quote: s });
      if (n === 0) out.push({ attribute: "active_backlogs", value: num(0), quote: s });
      continue;
    }
    if (n !== null) out.push({ attribute: "active_backlogs", value: num(n), quote: s });
    if (hist !== null) out.push({ attribute: "backlog_history", value: num(hist), quote: s });
    if (out.length) break;
  }
  return out;
}

function percentFact(seg: string, attr: string, keys: string): Fact | null {
  for (const s of sentences(seg)) {
    const a = s.match(new RegExp(`(?:${keys})[^%\\n]{0,40}?(\\d{2,3}(?:\\.\\d+)?)\\s*(?:%|percent|per cent)`, "i"));
    const b = s.match(new RegExp(`(\\d{2,3}(?:\\.\\d+)?)\\s*(?:%|percent|per cent)\\s*(?:marks\\s+)?(?:in|for|at)\\s+(?:the\\s+)?(?:${keys})`, "i"));
    const m = b ?? a;
    if (m) {
      const fromTo = s.match(/from\s+(\d{2,3}(?:\.\d+)?)\s*%?\s+to\s+(\d{2,3}(?:\.\d+)?)/i);
      return { attribute: attr, value: num(parseFloat(fromTo ? fromTo[2] : m[1])), quote: s };
    }
  }
  return null;
}
const TENTH = String.raw`10th|tenth|class\s*(?:x|10)\b|\bssc\b|secondary school|matric\w*|sslc|x\s*std`;
const TWELFTH = String.raw`12th|twelfth|class\s*(?:xii|12)\b|\bhsc\b|higher secondary|intermediate|\bpuc\b|senior secondary|xii`;

function boolFact(seg: string, attr: string, neg: RegExp, pos: RegExp): Fact | null {
  for (const s of sentences(seg)) {
    if (neg.test(s)) return { attribute: attr, value: bool(false), quote: s };
    if (pos.test(s)) return { attribute: attr, value: bool(true), quote: s };
  }
  return null;
}

export function extractFacts(seg: string): Fact[] {
  const facts: Fact[] = [];
  const add = (f: Fact | null) => { if (f && !facts.some((x) => x.attribute === f.attribute)) facts.push(f); };
  add(cgpaFact(seg));
  backlogFacts(seg).forEach(add);
  for (const s of sentences(seg)) {
    if (/\b(branch|department|dept|stream|discipline|programme|program|b\.?\s?tech|b\.?e\.?|m\.?\s?tech|engineering|engg|major|in)\b/i.test(s) || /\b(?:CSE|IT|ECE|EEE|ME|CIVIL)\b/.test(s)) {
      const br = findBranches(s);
      if (br.length === 1) { add({ attribute: "branch", value: str(br[0]), quote: s }); break; }
    }
  }
  for (const s of sentences(seg)) {
    const m = s.match(/\b(?:batch|class|graduating|graduation(?: year)?|passing out|pass-?out|passout|year of passing|expected graduation)\s*(?:of|year|in|:|-)?\s*(20\d\d)\b/i) ?? s.match(/\b(20\d\d)\s+(?:batch|graduate|pass-?out)/i);
    if (m) { add({ attribute: "graduation_year", value: num(+m[1]), quote: s }); break; }
  }
  add(percentFact(seg, "tenth_percent", TENTH));
  add(percentFact(seg, "twelfth_percent", TWELFTH));
  add(percentFact(seg, "attendance_percent", "attendance"));
  add(boolFact(seg, "already_placed",
    /\b(not (?:yet )?placed|unplaced|no (?:job )?offers?|has not been placed|yet to be placed|without an? offer|offer (?:was )?(?:revoked|rescinded|withdrawn|declined)|not holding an? offer)\b/i,
    /\b(already placed|has been placed|got placed|is placed|was placed|placed (?:at|with|in)|accepted (?:an? )?(?:offer|job)|holds? an? (?:job )?offer|has an? (?:job )?offer|received an? (?:job )?offer|selected (?:at|by|for)|offer letter from)\b/i));
  add(boolFact(seg, "disciplinary_action",
    /\b(no|without|nil|clean|clear)\s+(?:\w+\s+){0,2}(?:disciplinary|misconduct|malpractice)/i,
    /\b(disciplinary action|misconduct|malpractice|suspended|suspension|debarred|show[- ]cause|rusticat\w+|academic dishonesty)\b/i));
  add(boolFact(seg, "registered_for_drive",
    /\b(not registered|did not register|didn'?t register|missed (?:the )?registration|failed to register|registration (?:was )?(?:not|never) (?:received|completed|submitted)|has not registered|unregistered|late registration|registered after the deadline|after the (?:registration )?deadline)\b/i,
    /\b(registered (?:for|on|in|with)|has registered|completed (?:the )?registration|registration (?:confirmed|complete|completed|successful|received|done)|successfully registered|applied (?:for|to))\b/i));
  for (const s of sentences(seg)) {
    const m = s.match(/\bgap (?:of\s+)?(\d+|one|two|three)\s+years?/i) ?? s.match(/\b(\d+|one|two)[- ]year (?:education(?:al)? )?gap/i);
    if (m) { add({ attribute: "gap_years", value: num(toCount(m[1]) ?? 0), quote: s }); break; }
    if (/\bno (?:education(?:al)? |academic |year )?gaps?\b/i.test(s)) { add({ attribute: "gap_years", value: num(0), quote: s }); break; }
  }
  return facts;
}

// ---------------- policy criteria ----------------
const STALE_CLAUSE = /\b(draft|earlier|previous|prior|old|proposed|replac\w*|supersed\w*|was|were|withdrawn|instead of|no longer|rumou?r|not \d)/i;

export function extractCriteria(text: string): Criterion[] {
  const all = sentences(text);
  const out: Criterion[] = [];
  const push = (c: Criterion) => { if (!out.some((x) => x.attribute === c.attribute)) out.push(c); };
  // Prefer sentences that state the current rule over ones describing what it replaces.
  const ordered = [...all.filter((s) => !STALE_CLAUSE.test(s)), ...all.filter((s) => STALE_CLAUSE.test(s))];

  for (const s of ordered) {
    const re = new RegExp(CGPA, "i");
    const m = re.exec(s);
    if (!m) continue;
    const win = s.slice(Math.max(0, m.index - 50), m.index + m[0].length + 60);
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 60);
    const vals = [...after.matchAll(/(\d{1,2}(?:\.\d{1,2})?)/g)].map((x) => parseFloat(x[1])).filter((v) => v <= 10);
    const beforeVals = [...s.slice(Math.max(0, m.index - 30), m.index).matchAll(/(\d{1,2}(?:\.\d{1,2})?)/g)].map((x) => parseFloat(x[1])).filter((v) => v <= 10);
    const ft = after.match(/from\s+(\d{1,2}(?:\.\d{1,2})?)\s+to\s+(\d{1,2}(?:\.\d{1,2})?)/i);
    const v = ft ? parseFloat(ft[2]) : vals[0] ?? beforeVals[beforeVals.length - 1];
    if (v === undefined) continue;
    const strict = /\b(above|more than|greater than|exceed\w*|higher than|over)\b/i.test(win) && !/(or above|and above|or more|or higher|at least|minimum|min\.?|not less than|no less than|≥|>=|equal)/i.test(win);
    push({ attribute: "cgpa", operator: strict ? ">" : ">=", value: num(v), values: [], quote: s });
    break;
  }

  for (const s of ordered) {
    const t = lower(s);
    if (!new RegExp(BACKLOG).test(t)) continue;
    let m: RegExpMatchArray | null;
    const histo = /histor/.test(t);
    if ((m = t.match(new RegExp(`(?:at most|maximum(?: of)?|max\\.?|up to|upto|not more than|no more than|≤|<=|fewer than|less than)\\s*${COUNT}\\s+(?:${ACTIVE}\\s+)?${BACKLOG}`)))) {
      const n = toCount(m[1]) ?? 0;
      const lt = /fewer than|less than/.test(m[0]);
      push({ attribute: histo ? "backlog_history" : "active_backlogs", operator: "<=", value: num(lt ? n - 1 : n), values: [], quote: s });
    } else if ((m = t.match(new RegExp(`${BACKLOG}\\s*(?:allowed|permitted)?\\s*(?:≤|<=|up to|upto|at most|maximum|max\\.?)\\s*:?\\s*${COUNT}\\b`))) && toCount(m[1])) {
      push({ attribute: histo ? "backlog_history" : "active_backlogs", operator: "<=", value: num(toCount(m[1]) ?? 0), values: [], quote: s });
    } else if ((m = t.match(new RegExp(`${COUNT}\\s+(?:or fewer|or less)\\s+(?:${ACTIVE}\\s+)?${BACKLOG}`)))) {
      push({ attribute: histo ? "backlog_history" : "active_backlogs", operator: "<=", value: num(toCount(m[1]) ?? 0), values: [], quote: s });
    } else if (new RegExp(`(?:no|zero|nil|0|without(?: any)?|not have any|must not have(?: any)?|free (?:of|from)|clear of|should not have(?: any)?|cannot have(?: any)?)\\s+(?:history of\\s+)?(?:${ACTIVE}\\s+)?${BACKLOG}`).test(t) ||
      new RegExp(`${BACKLOG}\\s*[:\\-–]?\\s*(?:are\\s+|is\\s+)?(?:not\\s+(?:allowed|permitted|accepted|acceptable)|disqualif\\w+|prohibited|disallowed)`).test(t) ||
      new RegExp(`${ACTIVE}\\s+${BACKLOG}\\s*(?:must|should)\\s+be\\s+(?:zero|nil|0)`).test(t) ||
      new RegExp(`${BACKLOG}\\s*(?:allowed|permitted)?\\s*(?::|=|≤|<=|must be|should be)\\s*(?:0|zero|nil|none)\\b`).test(t)) {
      push({ attribute: histo && !new RegExp(ACTIVE).test(t) ? "backlog_history" : "active_backlogs", operator: "<=", value: num(0), values: [], quote: s });
    }
  }

  for (const s of ordered) {
    if (!/\b(branch|branches|stream|streams|discipline|disciplines|department|departments|open to|only|eligible|allowed|except|excluding|not open)\b/i.test(s)) continue;
    const br = findBranches(s);
    if (!br.length) continue;
    const neg = /\b(not open to|except|excluding|excluded|not eligible|ineligible|cannot apply|can'?t apply|barred|other than|not allowed|not permitted)\b/i.test(s);
    push({ attribute: "branch", operator: neg ? "not_in" : "in", value: str(br.join(", ")), values: br, quote: s });
    break;
  }

  for (const s of ordered) {
    const m = s.match(/\b(?:batch|class|graduating|graduation(?: year)?|passing out|pass-?out|passout|year of passing)\s*(?:of|year|in|:|-)?\s*(20\d\d)\b/i) ?? s.match(/\b(20\d\d)\s+(?:batch|graduates|pass-?outs?)/i);
    if (m && POLICY_WORDS.test(s + " eligible")) { push({ attribute: "graduation_year", operator: "==", value: num(+m[1]), values: [], quote: s }); break; }
  }

  for (const s of ordered) {
    const both = s.match(new RegExp(`(\\d{2,3}(?:\\.\\d+)?)\\s*(?:%|percent)[^.]{0,40}?(?:${TENTH})[^.]{0,20}?(?:and|&|,|as well as)\\s*(?:in\\s+)?(?:${TWELFTH})`, "i")) ??
      s.match(new RegExp(`(?:${TENTH})\\s*(?:and|&|,)\\s*(?:${TWELFTH})[^%\\n]{0,40}?(\\d{2,3}(?:\\.\\d+)?)\\s*(?:%|percent)`, "i"));
    if (both) {
      push({ attribute: "tenth_percent", operator: ">=", value: num(parseFloat(both[1])), values: [], quote: s });
      push({ attribute: "twelfth_percent", operator: ">=", value: num(parseFloat(both[1])), values: [], quote: s });
    }
  }
  for (const [attr, keys] of [["tenth_percent", TENTH], ["twelfth_percent", TWELFTH], ["attendance_percent", "attendance"]] as const) {
    const f = percentFact(ordered.join("\n"), attr, keys);
    if (f) push({ attribute: attr, operator: ">=", value: f.value, values: [], quote: f.quote });
  }

  for (const s of ordered) {
    if (/\b(already placed|placed students|students (?:who are |already )?placed|holding an? (?:job )?offer|with an? (?:existing |prior )?offer|one student,? one (?:job|offer)|(?:have|has) (?:already )?(?:accepted|received|secured) an? offer|unplaced students only|only unplaced)\b/i.test(s) &&
      /\b(not eligible|ineligible|cannot|can'?t|not allowed|barred|excluded|may not|will not|won'?t|only|disqualif\w+)\b/i.test(s)) {
      push({ attribute: "already_placed", operator: "==", value: bool(false), values: [], quote: s });
      break;
    }
  }
  for (const s of ordered) {
    if (/\b(no|without|free of|clean|clear)\s+(?:\w+\s+){0,2}(?:disciplinary|misconduct|malpractice)/i.test(s) ||
      /\b(disciplinary action|misconduct|malpractice|debarred)\b[^.]{0,60}\b(not eligible|ineligible|cannot|barred|disqualif\w+|excluded)\b/i.test(s)) {
      push({ attribute: "disciplinary_action", operator: "==", value: bool(false), values: [], quote: s });
      break;
    }
  }
  for (const s of ordered) {
    if (/\b(?:must|should|need to|needs to|required to|have to|has to)\s+(?:have\s+)?(?:registered|register)\b/i.test(s) || /\b(?:registered students only|only registered|registration (?:is )?(?:mandatory|compulsory|required))\b/i.test(s)) {
      push({ attribute: "registered_for_drive", operator: "==", value: bool(true), values: [], quote: s });
      break;
    }
  }
  for (const s of ordered) {
    const m = s.match(/\b(?:max(?:imum)?(?: of)?|up to|not more than|at most)\s+(\d+|one|two)\s+(?:years?\s+)?(?:of\s+)?(?:education(?:al)?\s+|academic\s+)?gaps?/i);
    if (m) { push({ attribute: "gap_years", operator: "<=", value: num(toCount(m[1]) ?? 0), values: [], quote: s }); break; }
    if (/\bno (?:education(?:al)? |academic |year )?gaps?\b/i.test(s)) { push({ attribute: "gap_years", operator: "<=", value: num(0), values: [], quote: s }); break; }
  }
  return out;
}

// ---------------- classification ----------------
function classify(doc: InputDoc, ctx: { targetHit: boolean }): { kind: DocKind; authority: "official" | "unofficial"; notes: string[] } {
  const raw = doc.raw;
  const type = lower(field(raw, ["type", "kind", "category", "doc_type", "document_type", "doctype", "record_type", "class", "label"]));
  const source = field(raw, ["source", "from", "issuer", "author", "sender", "issued_by", "issuedby", "channel", "origin", "by", "posted_by"]);
  const status = lower(field(raw, ["status", "state", "version", "stage"]));
  const text = doc.text;
  const notes: string[] = [];
  const officialSrc = OFFICIAL_SOURCE.test(source) || OFFICIAL_SOURCE.test(type);
  const unofficialSrc = /\b(student|friend|senior|junior|classmate|batchmate|alumni|alumnus|anonymous|unknown|parent|peer|group|whatsapp|telegram|social|rumou?r|self)\b/i.test(source);
  const casual = CASUAL.test(text) || CASUAL.test(source);
  const typeMsg = MESSAGE_TYPE.test(type) || /\bunofficial\b/.test(status);

  if ((typeMsg && !officialSrc) || unofficialSrc || (casual && !(officialSrc && !/forward|fwd|rumou?r|heard/i.test(text)))) {
    notes.push(unofficialSrc ? `unofficial source "${source}"` : typeMsg ? `marked as ${type}` : "informal / hearsay wording");
    return { kind: "message", authority: "unofficial", notes };
  }
  const hasCriteriaWord = POLICY_WORDS.test(text) || /\b(policy|criteria|eligibility|rule|circular|notice|jd|job description)\b/.test(type);
  if (/\b(correct|errat|corrigend|amend|rectif|revision|revaluation)\w*/.test(type) || CORRECTION_WORDS.test(text)) {
    if (hasCriteriaWord && !ctx.targetHit && /\b(policy|criteria|eligib\w*|cut-?off)\b/i.test(text)) {
      notes.push("policy amendment");
      return { kind: "policy", authority: "official", notes };
    }
    notes.push("official correction");
    return { kind: "correction", authority: "official", notes };
  }
  if (/\b(policy|criteria|eligibility|rule|circular|jd|job description|requirement)\b/.test(type)) return { kind: "policy", authority: "official", notes };
  if (/\b(record|transcript|marksheet|grade|result|report|profile|registration|backlog|academic|student)\b/.test(type)) return { kind: "student_record", authority: "official", notes };
  const crit = extractCriteria(text);
  if (crit.length && hasCriteriaWord && !ctx.targetHit) return { kind: "policy", authority: "official", notes };
  if (crit.length && !ctx.targetHit && (DRAFT_WORDS.test(text) || /\b(revision|revised|amended|amendment|addendum)\b/i.test(text))) return { kind: "policy", authority: "official", notes };
  if (status && /\b(draft|final|approved)\b/.test(status) && crit.length) return { kind: "policy", authority: "official", notes };
  return { kind: extractFacts(text).length ? "student_record" : "other", authority: "official", notes };
}

function isDraft(doc: InputDoc): boolean {
  const status = lower(field(doc.raw, ["status", "state", "version", "stage"]));
  if (/\bdraft|proposed|tentative\b/.test(status)) return true;
  if (/\b(final|approved|official|published)\b/.test(status)) return false;
  // Ignore "replaces the earlier draft (D2)": those mention a draft without being one.
  const t = doc.text.replace(/\b(?:replac\w*|supersed\w*|finali[sz]\w*|withdraw\w*|overrid\w*|earlier|previous|prior|old|the|a|this|that|any|in place of|instead of)\s+(?:\w+\s+){0,2}?(?:draft|proposal|proposed (?:policy|criteria|rules?))\b[^.;\n]*/gi, " ");
  const title = lower(field(doc.raw, ["title", "subject", "heading", "name"]));
  if (DRAFT_WORDS.test(title)) return true;
  if (DRAFT_WORDS.test(t)) return !(FINAL_WORDS.test(t) && /\bfinal\b/i.test(t) && !/\bnot (?:yet )?final/i.test(t));
  return false;
}

// ---------------- main ----------------
/** "Result pending", "CGPA not yet declared": which attributes does this text say are unknown? */
const GAP_WORDS = /\b(pending|awaited|awaiting|withheld|on hold|yet to be|not (?:yet )?(?:been )?(?:declared|published|announced|released|available|received|submitted|updated|uploaded|verified|finali[sz]ed|computed|issued|confirmed|on (?:file|record))|unavailable|not available|missing|under (?:re-?)?evaluation|re-?valuation|to be (?:declared|announced|confirmed|updated)|no record|not found|incomplete)\b/i;
const GAP_TOPICS: [string, RegExp][] = [
  ["cgpa", new RegExp(`${CGPA}|\\b(results?|marks?|grades?|sgpa|transcript|semester|scorecard|mark ?sheet|percentage)\\b`, "i")],
  ["active_backlogs", new RegExp(`${BACKLOG}|\\b(results?|exams?|re-?exam|clearance|no.?dues)\\b`, "i")],
  ["branch", /\b(branch|department|programme|program|discipline)\b/i],
  ["graduation_year", /\b(batch|graduation|passing year|year of passing)\b/i],
  ["already_placed", /\b(placement status|offer|placed)\b/i],
  ["disciplinary_action", /\b(disciplinary|misconduct|inquiry|enquiry)\b/i],
  ["registered_for_drive", /\b(registration|registered|application)\b/i],
];
export function gapAttributes(seg: string): string[] {
  const out = new Set<string>();
  for (const s of sentences(seg)) {
    if (!GAP_WORDS.test(s)) continue;
    // "no backlogs pending" is a count, not a gap.
    if (new RegExp(`\\b(no|zero|0|nil|none)\\s+(?:active\\s+)?${BACKLOG}\\s+pending`, "i").test(s)) continue;
    for (const [attr, re] of GAP_TOPICS) if (re.test(s)) out.add(attr);
  }
  return [...out];
}

export function extract(question: string, docs: InputDoc[], hints: { student?: string; drive?: string } = {}): Extraction {
  const { student, drive } = parseQuestion(question, docs, hints);
  const tTokens = nameTokens(student);
  // "Nexa Technologies": match on "Nexa", never on the generic suffix shared with other companies.
  const GENERIC = /^(technologies|technology|tech|labs?|systems?|solutions?|ltd|pvt|private|limited|inc|corp|corporation|co|company|software|analytics|services|global|india|consulting|group|international|digital|networks?|industries|enterprises?)$/i;
  const driveTokens = nameTokens(drive).filter((t) => !GENERIC.test(t)).concat(nameTokens(drive).every((t) => GENERIC.test(t)) ? nameTokens(drive) : []);
  const ids = docs.map((d) => d.id);
  const idRes = ids.map((id) => ({ id, re: new RegExp(`(?<![\\w-])${esc(id)}(?![\\w])`, "i") }));

  // Aliases (roll numbers) of the target, learned from docs that name them.
  const aliases = new Set<string>();
  const qAlias = question.match(/\b([A-Z]{1,3}-?\d{2,}[A-Z0-9]*|\d{2}[A-Z]{2,4}\d{2,4})\b/);
  if (qAlias) aliases.add(qAlias[1]);
  const others = otherNames(docs, student, drive);
  for (const d of docs) {
    if (!namesTarget(d.text, tTokens)) continue;
    const seg = studentSegment(d.text, tTokens, [], others) ?? "";
    for (const m of seg.matchAll(ALIAS_RE)) if (!/^(20\d\d)$/.test(m[1])) aliases.add(m[1]);
  }
  const aliasList = [...aliases];

  const anyMentionsDrive = docs.some((d) => driveTokens.some((t) => mentions(d.text, t)) && POLICY_WORDS.test(d.text));

  const out: DocExtraction[] = docs.map((d) => {
    const seg = studentSegment(d.text, tTokens, aliasList, others);
    const { kind, authority, notes } = classify(d, { targetHit: !!seg });
    const dateField = field(d.raw, ["date", "issued", "issued_on", "issue_date", "dated", "created", "created_at", "timestamp", "updated", "updated_at", "effective", "effective_date", "published"]);
    const date = parseDate(dateField) ?? parseDate(d.text);
    const supersedes: string[] = [];
    if (authority === "official") {
      for (const s of sentences(d.text)) {
        if (!SUPERSEDE_VERBS.test(s)) continue;
        for (const { id, re } of idRes) if (id !== d.id && re.test(s)) supersedes.push(id);
      }
    }
    const e: DocExtraction = {
      id: d.id, kind, authority, policy_status: "none", drive: null, student: null, date,
      supersedes: [...new Set(supersedes)], criteria: [], facts: [], rank: 0, revised: false, notes,
    };
    if (kind === "policy") {
      e.policy_status = isDraft(d) ? "draft" : "final";
      e.criteria = extractCriteria(d.text);
      const mentionsDrive = driveTokens.some((t) => mentions(d.text, t));
      const general = GENERAL_POLICY.test(d.text);
      e.drive = mentionsDrive ? drive : general ? null : "(other)";
      e.appliesToDrive = mentionsDrive || general || !anyMentionsDrive;
      e.revised = REVISED_WORDS.test(d.text) && e.policy_status === "final";
      e.notes!.push(`${e.policy_status} policy${mentionsDrive ? ` for ${drive}` : general ? " (all drives)" : ""}`);
      if (!e.appliesToDrive) e.notes!.push(`not about ${drive}`);
    } else if (seg) {
      e.student = student;
      e.facts = extractFacts(seg);
      e.gaps = gapAttributes(seg).filter((a) => !e.facts.some((f) => f.attribute === a || (a === "active_backlogs" && f.attribute === "backlog_history")));
      e.rank = kind === "correction" ? 3 : PROVISIONAL_WORDS.test(seg) ? 1 : 2;
      if (e.rank === 1) e.notes!.push("provisional record");
    } else if (kind !== "message") {
      e.student = null;
    }
    if (kind === "message" && seg) { e.student = student; e.facts = extractFacts(seg); }
    return e;
  });
  // A correction that only cites "D3" (not the name) is about whoever D3 is about.
  for (const e of out) {
    if (e.kind !== "correction" || e.student || e.authority !== "official") continue;
    if (e.supersedes.some((id) => out.find((o) => o.id === id)?.student)) {
      const d = docs.find((x) => x.id === e.id)!;
      e.student = student;
      e.facts = extractFacts(d.text);
      e.rank = 3;
    }
  }
  return { target_student: student, target_drive: drive, documents: out };
}
