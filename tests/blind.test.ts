import { describe, expect, it } from "vitest";
import { runCase } from "../src/engine";

/**
 * "Blind" packets written in styles the lab does not use (different names, symbols,
 * ID formats, terse templates), to check the parser generalises beyond its own examples.
 */
type Doc = { id: string; [k: string]: unknown };
const filler = (from: number, n: number): Doc[] =>
  Array.from({ length: n }, (_, i) => ({ id: `R${from + i}`, text: `Campus notice ${from + i}: seminar hall ${String.fromCharCode(65 + (i % 5))} is booked for workshops.` }));

const run = (question: string, docs: Doc[]) => runCase({ caseId: "blind", question, documents: docs }).result;
const sorted = (a: string[]) => [...a].sort();

describe("blind phrasing variety", () => {
  it("terse template with ≥ and 'Active backlogs: 0'", () => {
    const docs = [
      { id: "R1", text: "Drive: Zentrix | Status: FINAL | Eligibility: CGPA ≥ 7.5; Active backlogs: 0" },
      { id: "R2", text: "Drive: Zentrix | Status: DRAFT | Eligibility: CGPA ≥ 8.0" },
      { id: "R3", text: "Student record | Name: Kavya Pillai | CGPA: 7.9 | Branch: IT" },
      { id: "R4", text: "Backlog register | Name: Kavya Pillai | Active backlogs: 0" },
      ...filler(5, 26),
    ];
    const r = run("Is Kavya Pillai eligible for Zentrix?", docs);
    expect(r.decision).toBe("eligible");
    expect(sorted(r.evidence)).toEqual(["R1", "R3", "R4"]);
  });

  it("correction cites the record id but not the name", () => {
    const docs = [
      { id: "R1", text: "Final placement policy — Zentrix: minimum CGPA 7.0, no pending backlogs." },
      { id: "R3", text: "Transcript (Registrar): Kavya Pillai, CGPA 7.4." },
      { id: "R4", text: "Exam branch: Kavya Pillai — zero active arrears." },
      { id: "R9", text: "Correction notice from Registrar: the CGPA in R3 should read 6.7 (data entry error)." },
      ...filler(10, 26),
    ];
    const r = run("Can Kavya Pillai apply to the Zentrix drive?", docs);
    expect(r).toEqual({ decision: "ineligible", evidence: ["R1", "R9"] });
  });

  it("an email from a student is not evidence", () => {
    const docs = [
      { id: "R1", type: "policy", status: "final", text: "Zentrix eligibility: CGPA 6.5 or above and no active backlogs." },
      { id: "R2", type: "transcript", source: "Registrar", text: "Kavya Pillai — CGPA 8.2" },
      { id: "R3", type: "email", source: "Kavya Pillai (student)", text: "Hi, I have cleared all my backlogs, please consider me." },
      ...filler(4, 27),
    ];
    const r = run("Does Kavya qualify for Zentrix?", docs);
    expect(r).toEqual({ decision: "insufficient_info", evidence: ["R1"] });
  });

  it("dated corrections: the latest wins", () => {
    const docs = [
      { id: "R1", text: "Placement cell FINAL: Zentrix requires CGPA at least 7.0 and no active backlogs." },
      { id: "R2", text: "Registrar transcript dated 01/10/2026: Kavya Pillai, CGPA 7.2, no active backlogs." },
      { id: "R3", text: "Registrar correction dated 05/11/2026: Kavya Pillai's CGPA amended to 6.9." },
      { id: "R4", text: "Registrar correction dated 20/11/2026: after re-evaluation Kavya Pillai's CGPA is revised to 7.1." },
      ...filler(5, 26),
    ];
    const r = run("Is Kavya Pillai eligible for the Zentrix drive?", docs);
    expect(r.decision).toBe("eligible");
    expect(sorted(r.evidence)).toEqual(["R1", "R2", "R4"]);
  });

  it("percent thresholds in 10th and 12th", () => {
    const docs = [
      { id: "R1", text: "Zentrix final eligibility: 60% in 10th and 12th; CGPA 6.0 and above." },
      { id: "R2", text: "Kavya Pillai academic profile: Class 10 — 91%, Class 12 — 58%, CGPA 8.0." },
      ...filler(3, 28),
    ];
    const r = run("Is Kavya Pillai eligible for Zentrix?", docs);
    expect(r).toEqual({ decision: "ineligible", evidence: ["R1", "R2"] });
  });

  it("documents as an id→text map", () => {
    const map: Record<string, string> = {
      R1: "Zentrix — final policy: CGPA 7 or above, no active backlogs.",
      R2: "Exam cell: Kavya Pillai has 2 active backlogs.",
      R3: "Registrar: Kavya Pillai, CGPA 9.0.",
    };
    for (let i = 4; i <= 30; i++) map[`R${i}`] = `Notice ${i}: canteen menu updated.`;
    const out = runCase({ case_id: "m", question: "Kavya Pillai — Zentrix drive eligibility?", documents: map }).result;
    expect(out).toEqual({ decision: "ineligible", evidence: ["R1", "R2"] });
  });

  it("never returns invalid evidence on garbage input", () => {
    const docs = Array.from({ length: 30 }, (_, i) => ({ id: `X${i}`, text: "lorem ipsum" }));
    const r = run("???", docs);
    expect(r.evidence.length).toBeGreaterThanOrEqual(1);
    expect(r.evidence.length).toBeLessThanOrEqual(5);
    expect(r.decision).toBe("insufficient_info");
  });
});

describe("blind: colon-style rules", () => {
  it("'Active backlogs: not permitted' is a rule", () => {
    const docs = [
      { id: "D1", text: "Nexa final criteria — CGPA: minimum 7.0. Active backlogs: not permitted." },
      { id: "D3", text: "Asha Verma | CGPA 7.1 | Backlogs 1" },
      ...filler(4, 28),
    ];
    expect(run("Does Asha qualify for Nexa?", docs)).toEqual({ decision: "ineligible", evidence: ["D1", "D3"] });
  });
});
