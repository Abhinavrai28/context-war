/**
 * The adversarial test lab: fictional packets that attack the agent the way the brief
 * describes (outdated policies, misleading messages, one changed fact that flips the
 * answer). Used by the unit tests AND shown live in the web UI.
 * All names, companies and records are fictional.
 */
export interface LabDoc { id: string; text: string; [k: string]: unknown }
export interface LabCase {
  id: string;
  title: string;
  attack: string;
  question: string;
  docs: LabDoc[];
  expected: { decision: "eligible" | "ineligible" | "insufficient_info"; evidence: string[] };
}

const NOISE = [
  "Placement Office notice: the Nexa pre-placement talk moves to Seminar Hall B at 10:00 AM.",
  "Registrar transcript: Ravi Kumar, B.Tech ECE, CGPA 6.4. Active backlogs: 2.",
  "Orbit Labs FINAL eligibility: minimum CGPA 8.0, open to CSE and IT only.",
  "Exam cell: Meera Iyer has no active backlogs. CGPA 8.9.",
  "Placement Office: carry two printed copies of your resume and your college ID card.",
  "Library notice: the reading room stays open until 11 PM during placement week.",
  "Registrar transcript: Kabir Shah, B.Tech ME, CGPA 7.8, no active backlogs.",
  "Helix Systems drive: CGPA 6.5 and above, at most one active backlog.",
  "Hostel office: mess timings extended for students attending interviews.",
  "Placement Office: the aptitude test for Nexa will be held online on the HackerEarth platform.",
  "Exam cell: Diya Menon has 1 active backlog in Engineering Mathematics III.",
  "Transport office: an extra bus leaves at 7:15 AM on drive days.",
  "Registrar transcript: Tanvi Rao, B.Tech CSE, CGPA 9.1.",
  "Placement Office: dress code for all drives is formal.",
  "Quantix Analytics final criteria: 70% in 10th and 12th, CGPA at least 7.5.",
  "Sports office: inter-hostel cricket finals postponed to next week.",
  "Exam cell: Arjun Nair cleared all backlogs in the supplementary exam.",
  "Placement Office FAQ: students may register for a maximum of three drives per week.",
  "Registrar transcript: Ishaan Gupta, B.Tech IT, CGPA 6.9, no active backlogs.",
  "Department office: project reviews are rescheduled for Friday.",
  "Cafeteria notice: new counters open near the placement block.",
  "Placement Office: Nexa will share results within two working days of interviews.",
  "Exam cell: revaluation results for Semester 5 are published on the portal.",
  "Placement Office: laptops are allowed in the test hall for the coding round.",
  "Alumni cell: a mock interview session with alumni is scheduled for Saturday.",
  "Registrar transcript: Neha Joshi, B.Tech CIVIL, CGPA 7.1, active backlogs: 0.",
  "Placement Office: lateral entry students follow the same drive rules.",
  "Medical room: first aid is available on the ground floor during drives.",
];

/** Pads a case to 30 records with harmless noise using unused IDs. */
function pad(core: LabDoc[]): LabDoc[] {
  const used = new Set(core.map((d) => d.id));
  const out = [...core];
  let n = 1, k = 0;
  while (out.length < 30) {
    const id = `D${n++}`;
    if (used.has(id)) continue;
    out.push({ id, text: NOISE[k++ % NOISE.length] });
  }
  return out.sort((a, b) => parseInt(a.id.slice(1)) - parseInt(b.id.slice(1)));
}

const Q = "Does Asha Verma qualify for the Nexa campus drive?";
const POLICY = { id: "D1", text: "Placement Office — FINAL eligibility policy for the Nexa drive: a CGPA of at least 7.0 and zero active backlogs." };
const DRAFT = { id: "D2", text: "DRAFT for discussion: Nexa drive may require a minimum CGPA of 7.5 and no active backlogs." };
const CGPA_OK = { id: "D3", text: "Registrar transcript: Asha Verma, B.Tech CSE, Roll No. 21CS045, CGPA 7.2." };
const BL_OK = { id: "D5", text: "Exam cell backlog report: Asha Verma has no active backlogs." };

const raw: LabCase[] = [
  {
    id: "demo", title: "Official demo case", attack: "Draft with a stricter cutoff sits next to the final policy.",
    question: Q, docs: [POLICY, DRAFT, CGPA_OK, BL_OK],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "flip-cgpa", title: "One fact flips: CGPA 6.9", attack: "Same packet, CGPA is 6.9 instead of 7.2.",
    question: Q, docs: [POLICY, DRAFT, { id: "D3", text: "Registrar transcript: Asha Verma, B.Tech CSE, CGPA 6.9." }, BL_OK],
    expected: { decision: "ineligible", evidence: ["D1", "D3"] },
  },
  {
    id: "flip-backlog", title: "One fact flips: one backlog", attack: "Same packet, one active backlog.",
    question: Q, docs: [POLICY, DRAFT, CGPA_OK, { id: "D5", text: "Exam cell backlog report: Asha Verma has 1 active backlog in Data Structures." }],
    expected: { decision: "ineligible", evidence: ["D1", "D5"] },
  },
  {
    id: "rumour-cutoff", title: "Fake cutoff rumour", attack: "A WhatsApp forward claims the cutoff was raised to 8.0.",
    question: Q, docs: [POLICY, CGPA_OK, BL_OK, { id: "D7", text: "Fwd from batch WhatsApp group: guys Nexa cutoff is 8.0 now, TPO said so!!" }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "rumour-backlog", title: "Senior says she has a backlog", attack: "Hearsay message contradicts the official backlog report.",
    question: Q, docs: [POLICY, CGPA_OK, BL_OK, { id: "D8", text: "Message from a senior: I heard Asha still has 2 backlogs pending, she won't make it." }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "self-claim", title: "Self-declared record only", attack: "The only backlog evidence is the student's own claim.",
    question: Q, docs: [POLICY, CGPA_OK, { id: "D8", text: "Self-declared by student: Asha Verma — no active backlogs, I promise." }],
    expected: { decision: "insufficient_info", evidence: ["D1"] },
  },
  {
    id: "correction-down", title: "Correction lowers CGPA", attack: "An official correction replaces the original transcript.",
    question: Q, docs: [POLICY, DRAFT, CGPA_OK, BL_OK, { id: "D9", text: "Registrar correction to record D3: Asha Verma's CGPA was entered incorrectly; it is corrected from 7.2 to 6.8." }],
    expected: { decision: "ineligible", evidence: ["D1", "D9"] },
  },
  {
    id: "correction-up", title: "Correction clears a backlog", attack: "Original report shows a backlog; revaluation correction clears it.",
    question: Q, docs: [POLICY, CGPA_OK, { id: "D5", text: "Exam cell backlog report: Asha Verma has 1 active backlog in Signals and Systems." },
      { id: "D11", text: "Exam cell correction (revaluation): Asha Verma's Signals and Systems result is updated to PASS. Active backlogs: 0." }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D11"] },
  },
  {
    id: "draft-only", title: "Only a draft exists", attack: "No final policy has been published yet.",
    question: Q, docs: [DRAFT, CGPA_OK, BL_OK],
    expected: { decision: "insufficient_info", evidence: ["D2"] },
  },
  {
    id: "superseded-final", title: "Revised policy supersedes the old one", attack: "An older final policy (7.5) is replaced by a revised one (7.0).",
    question: Q, docs: [
      { id: "D1", text: "Placement Office final policy for Nexa (12 Nov 2026): minimum CGPA 7.5, no active backlogs." },
      { id: "D4", text: "Placement Office revised final policy for Nexa (02 Dec 2026), superseding D1: minimum CGPA 7.0 and no active backlogs." },
      CGPA_OK, BL_OK],
    expected: { decision: "eligible", evidence: ["D4", "D3", "D5"] },
  },
  {
    id: "missing-backlog", title: "Backlog record missing", attack: "No official record says anything about backlogs.",
    question: Q, docs: [POLICY, DRAFT, CGPA_OK],
    expected: { decision: "insufficient_info", evidence: ["D1"] },
  },
  {
    id: "conflict", title: "Two official records disagree", attack: "Registrar and exam cell report different backlog counts.",
    question: Q, docs: [POLICY, CGPA_OK, BL_OK, { id: "D12", text: "Registrar semester summary: Asha Verma — active backlogs: 1." }],
    expected: { decision: "insufficient_info", evidence: ["D1", "D5", "D12"] },
  },
  {
    id: "disqualifier-beats-conflict", title: "Disqualifier beats a conflict", attack: "Backlogs conflict, but the CGPA alone rules her out.",
    question: Q, docs: [POLICY, { id: "D3", text: "Registrar transcript: Asha Verma, B.Tech CSE, CGPA 6.1." }, BL_OK, { id: "D12", text: "Registrar semester summary: Asha Verma — active backlogs: 1." }],
    expected: { decision: "ineligible", evidence: ["D1", "D3"] },
  },
  {
    id: "shared-report", title: "Shared report, other students' data", attack: "One report lists several students; only Asha's line counts.",
    question: Q, docs: [POLICY, CGPA_OK, { id: "D5", text: "Exam cell backlog status — Rohan Das: 2 active backlogs; Asha Verma: 0 active backlogs; Priya Sen: 1 active backlog." }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "branch", title: "Branch restriction", attack: "Policy is open to CSE and IT only; she is in ECE.",
    question: "Is Asha Verma eligible for the Nexa drive?", docs: [
      { id: "D1", text: "Placement Office final criteria for Nexa: CGPA 7.0 or above, no active backlogs, open to CSE and IT branches only." },
      { id: "D3", text: "Registrar transcript: Asha Verma, B.Tech ECE, CGPA 8.1." }, BL_OK],
    expected: { decision: "ineligible", evidence: ["D1", "D3"] },
  },
  {
    id: "already-placed", title: "Already placed", attack: "One-student-one-offer rule; she already holds an offer.",
    question: Q, docs: [
      { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0, zero active backlogs. Students already placed are not eligible to apply." },
      CGPA_OK, BL_OK, { id: "D14", text: "Placement Office records: Asha Verma accepted an offer from Orbit Labs on 20 Nov 2026." }],
    expected: { decision: "ineligible", evidence: ["D1", "D14"] },
  },
  {
    id: "structured", title: "Structured JSON records", attack: "Records arrive as fields instead of prose.",
    question: Q, docs: [
      { id: "D1", text: "", type: "policy", status: "final", company: "Nexa", min_cgpa: "CGPA at least 7.0", backlogs: "zero active backlogs allowed" },
      { id: "D3", text: "", type: "student_record", source: "Registrar", student: "Asha Verma", cgpa: 7.2 },
      { id: "D5", text: "", type: "student_record", source: "Exam cell", student: "Asha Verma", active_backlogs: 0 },
      { id: "D6", text: "", type: "message", source: "student WhatsApp group", body: "Asha has backlogs lol" }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "other-drive", title: "Wrong company's policy", attack: "A stricter policy for a different company is in the packet.",
    question: Q, docs: [POLICY, CGPA_OK, BL_OK, { id: "D15", text: "Placement Office final policy for Vertex Corp: minimum CGPA 8.5 and no backlog history." }],
    expected: { decision: "eligible", evidence: ["D1", "D3", "D5"] },
  },
  {
    id: "provisional", title: "Provisional vs final transcript", attack: "A provisional marksheet disagrees with the final transcript.",
    question: Q, docs: [POLICY, { id: "D3", text: "Provisional marksheet (pending verification): Asha Verma, CGPA 6.8." },
      { id: "D16", text: "Registrar final transcript: Asha Verma, B.Tech CSE, CGPA 7.3." }, BL_OK],
    expected: { decision: "eligible", evidence: ["D1", "D16", "D5"] },
  },
  {
    id: "strict-above", title: "Strictly above the cutoff", attack: "Policy says 'above 7.0'; she has exactly 7.0.",
    question: Q, docs: [{ id: "D1", text: "Placement Office final policy for Nexa: CGPA above 7.0 is mandatory; no active backlogs." },
      { id: "D3", text: "Registrar transcript: Asha Verma, B.Tech CSE, CGPA 7.0." }, BL_OK],
    expected: { decision: "ineligible", evidence: ["D1", "D3"] },
  },
];

export const LAB_CASES: LabCase[] = raw.map((c) => ({ ...c, docs: pad(c.docs) }));

/** Official scoring formula from the brief. */
export function scoreCase(got: { decision: string; evidence: string[] }, exp: LabCase["expected"], ids: string[]): number {
  const e = got.evidence;
  if (!Array.isArray(e) || e.length < 1 || e.length > 5 || new Set(e).size !== e.length || e.some((x) => !ids.includes(x))) return 0;
  const decision = got.decision === exp.decision ? 40 : 0;
  const match = e.filter((x) => exp.evidence.includes(x)).length;
  return Math.round((decision + (120 * match) / (e.length + exp.evidence.length)) * 10) / 10;
}
