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

describe("review regressions", () => {
  const P = { id: "D1", text: "Placement Office FINAL policy for Nexa: CGPA at least 7.0 and zero active backlogs." };
  const BL = { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." };
  const CG = { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." };
  const Q = "Does Asha Verma qualify for the Nexa drive?";
  const pad = (d: Doc[]) => [...d, ...filler(40, 30 - d.length)];

  it("a record that mentions a 'requirement' is still a record", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar note: Asha Verma meets the minimum CGPA requirement; her CGPA is 7.2." }]));
    expect(r.decision).toBe("eligible");
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D5"]);
  });
  it("Asha Rao is not Asha Verma", () => {
    const r = run(Q, pad([P, BL, CG, { id: "D8", text: "Registrar transcript: Asha Rao, CGPA 6.1." }]));
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D5"]);
  });
  it("a draft revision cannot cancel the final policy", () => {
    const r = run(Q, pad([P, BL, CG, { id: "D2", text: "DRAFT proposed revision to D1: CGPA 7.5 for Nexa." }]));
    expect(r.decision).toBe("eligible");
  });
  it("a corrigendum that changes one rule keeps the others", () => {
    const r = run(Q, pad([P, { id: "D5", text: "Exam cell: Asha Verma has 2 active backlogs." }, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 6.8." },
      { id: "D9", text: "Placement Office corrigendum to D1: the Nexa CGPA cutoff is revised to 6.5." }]));
    expect(r).toEqual({ decision: "ineligible", evidence: ["D1", "D5"] });
  });
  it("question wording variants all resolve", () => {
    for (const q of ["Check whether Asha Verma can apply to Nexa.", "Asha Verma – Nexa eligibility?", "Determine if Asha Verma is eligible for Nexa's drive.",
      "Should the placement office allow Asha Verma into the Nexa drive?"]) {
      expect(run(q, pad([P, BL, CG])).decision).toBe("eligible");
    }
  });
  it("a generic company suffix does not pull in another company's policy", () => {
    const r = run("Is Asha Verma eligible for the Nexa Technologies drive?", pad([
      { id: "D1", text: "Final policy for Nexa Technologies: CGPA at least 7.0, no active backlogs." }, BL, CG,
      { id: "D7", text: "Final policy for Orbit Technologies: CGPA at least 9.0." }]));
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D5"]);
  });
});

describe("organiser FAQ: evidence for insufficient_info", () => {
  const P = { id: "D1", text: "Placement Office FINAL policy for Nexa: CGPA at least 7.0 and zero active backlogs." };
  const Q = "Does Asha qualify for the Nexa drive?";
  const pad = (d: Doc[]) => [...d, ...filler(60, 30 - d.length)];

  it("missing record: cite the policy plus the 'result pending' notice", () => {
    const r = run(Q, pad([P, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.4." },
      { id: "D6", text: "Exam cell notice: Asha Verma's semester 6 result is pending; backlog status will be updated after declaration." }]));
    expect(r.decision).toBe("insufficient_info");
    expect(sorted(r.evidence)).toEqual(["D1", "D6"]);
  });
  it("missing record with no notice: cite the policy alone", () => {
    const r = run(Q, pad([P, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.4." }]));
    expect(r).toEqual({ decision: "insufficient_info", evidence: ["D1"] });
  });
  it("'no backlogs pending' is a count, not a gap", () => {
    const r = run(Q, pad([P, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.4." }, { id: "D5", text: "Exam cell: Asha Verma has no backlogs pending." }]));
    expect(r.decision).toBe("eligible");
  });
  it("conflict: cite the policy and both records", () => {
    const r = run(Q, pad([P, { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." },
      { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.4." }, { id: "D4", text: "Academic section record: Asha Verma, CGPA 6.6." }]));
    expect(r.decision).toBe("insufficient_info");
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D4"]);
  });
  it("CGPA not yet declared counts as the gap for cgpa", () => {
    const r = run(Q, pad([P, { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." },
      { id: "D7", text: "Registrar: Asha Verma's CGPA has not been declared yet due to revaluation." }]));
    expect(r.decision).toBe("insufficient_info");
    expect(sorted(r.evidence)).toEqual(["D1", "D7"]);
  });
});

describe("founder's answers (WhatsApp group)", () => {
  const P = { id: "D1", text: "Placement Office FINAL policy for Nexa: CGPA at least 7.0 and zero active backlogs." };
  const BL = { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." };
  const Q = "Does Asha qualify for the Nexa drive?";
  const pad = (d: Doc[]) => [...d, ...filler(80, 30 - d.length)];

  it("(1) conflicting values that both pass -> eligible, policy + either record", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." }, { id: "D4", text: "Academic section record: Asha Verma, CGPA 7.6." }]));
    expect(r.decision).toBe("eligible");
    expect(r.evidence).toContain("D1");
    expect(r.evidence).toContain("D5");
    expect(r.evidence.filter((id) => id === "D3" || id === "D4")).toHaveLength(1);
  });
  it("(1) conflicting values that both fail -> ineligible, policy + either record", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 6.2." }, { id: "D4", text: "Academic section record: Asha Verma, CGPA 6.6." }]));
    expect(r.decision).toBe("ineligible");
    expect(r.evidence).toHaveLength(2);
    expect(r.evidence[0]).toBe("D1");
  });
  it("(1) a conflict across the cutoff is still insufficient_info", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." }, { id: "D4", text: "Academic section record: Asha Verma, CGPA 6.6." }]));
    expect(r.decision).toBe("insufficient_info");
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D4"]);
  });
  it("(2) gap and conflict together: one reason only", () => {
    const r = run(Q, pad([P, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." }, { id: "D4", text: "Academic section record: Asha Verma, CGPA 6.6." },
      { id: "D6", text: "Exam cell notice: Asha Verma's semester result is pending; backlog status awaited." }]));
    expect(r.decision).toBe("insufficient_info");
    const e = sorted(r.evidence);
    expect([JSON.stringify(["D1", "D3", "D4"]), JSON.stringify(["D1", "D6"])]).toContain(JSON.stringify(e));
  });
  it("(3) amended clause decides -> cite the original and the amendment", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 6.8." },
      { id: "D9", text: "Placement Office corrigendum to D1: the Nexa CGPA cutoff is revised to 6.5." }]));
    expect(r.decision).toBe("eligible");
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D5", "D9"]);
  });
  it("(3) amended clause decides an ineligible case -> both policies + record", () => {
    const r = run(Q, pad([P, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
      { id: "D9", text: "Placement Office corrigendum to D1: the Nexa CGPA cutoff is revised to 7.5." }]));
    expect(r.decision).toBe("ineligible");
    expect(sorted(r.evidence)).toEqual(["D1", "D3", "D9"]);
  });
  it("(4) only a draft -> insufficient_info, cite the draft", () => {
    const r = run(Q, pad([{ id: "D2", text: "DRAFT policy for Nexa (not final): CGPA at least 7.5." }, BL, { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." }]));
    expect(r).toEqual({ decision: "insufficient_info", evidence: ["D2"] });
  });
});
