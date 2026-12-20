import { it, expect } from "vitest";
import { runCase } from "../src/engine";
const fill = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `D${100 + i}`, text: [
  "Notice: The library will remain closed on Saturday for stock verification.",
  "Hostel mess menu revised for the winter session.",
  "Orbit Labs placement drive: final eligibility CGPA 8.0, no backlogs.",
  "Registrar transcript: Rohan Mehta, CGPA 6.1.",
  "Exam cell: Rohan Mehta has 2 active backlogs.",
  "Sports week registrations open till Friday.",
  "Training and Placement Cell: Mock interview schedule for Batch 2027.",
][i % 7] }));
const C: [string, string, { id: string; text: string }[], string][] = [
 ["T&P cell wording", "Is Priya Nair eligible for the Zentrix drive?", [
   { id: "R1", text: "Training & Placement Cell — Zentrix Systems campus drive (final). Eligibility: CGPA of 7.5 and above; no standing arrears." },
   { id: "R2", text: "Grade card issued by the Controller of Examinations: Priya Nair, cumulative GPA 7.8." },
   { id: "R3", text: "Controller of Examinations: Priya Nair has cleared all subjects; no arrears outstanding." }], "eligible R1 R2 R3"],
 ["10-point decimals and 'below'", "Can Karan Shah apply for the Lumen drive?", [
   { id: "P1", text: "Final notice — Lumen Analytics: Students with CGPA below 7.00 are not eligible. Students with any active backlog are not eligible." },
   { id: "P2", text: "Official transcript (Academic Office): Karan Shah — CGPA 6.95." },
   { id: "P3", text: "Exam branch: Karan Shah — active backlogs: 0." }], "ineligible P1 P2"],
 ["percentage cutoff", "Does Meera Iyer meet the Vertex drive criteria?", [
   { id: "D1", text: "Vertex Corp final eligibility: minimum 60% in 10th and 12th, CGPA 6.5 or more." },
   { id: "D2", text: "Admissions office record: Meera Iyer scored 58% in Class 12 and 82% in Class 10." },
   { id: "D3", text: "Registrar: Meera Iyer, CGPA 8.1." }], "ineligible D1 D2"],
 ["dated correction chain", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript (05 Nov 2026): Asha Verma, CGPA 6.9." },
   { id: "D6", text: "Registrar erratum (20 Nov 2026): Asha Verma's CGPA was recorded incorrectly in D3; the correct CGPA is 7.3." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "eligible D1 D6 D5"],
 ["email-style rumour from faculty", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." },
   { id: "D7", text: "Email from a classmate: Asha told me she failed Maths III, so she has a backlog now." }], "eligible D1 D3 D5"],
 ["official record says backlog", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D5", text: "Exam cell record: Asha Verma — 1 backlog (Maths III), not yet cleared." }], "ineligible D1 D5"],
 ["roll-number only record", "Does Asha Verma (21CS045) qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Roll No. 21CS045, CGPA 7.2." },
   { id: "D5", text: "Exam cell: 21CS045 has no active backlogs." }], "eligible D1 D3 D5"],
 ["policy in table form", "Is Asha eligible for Nexa?", [
   { id: "D1", text: "Nexa Technologies — Final Eligibility Criteria | CGPA: ≥ 7.0 | Active backlogs: Nil" },
   { id: "D3", text: "Registrar | Student: Asha Verma | CGPA: 7.2" },
   { id: "D5", text: "Exam Cell | Student: Asha Verma | Active backlogs: Nil" }], "eligible D1 D3 D5"],
 ["self-declared form only", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D8", text: "Student self-declaration form: I, Asha Verma, declare that I have no active backlogs." }], "insufficient_info D1"],
 ["backlog cleared later", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D5", text: "Exam cell (10 Oct 2026): Asha Verma has 1 active backlog." },
   { id: "D9", text: "Exam cell correction (28 Nov 2026): Asha Verma cleared her backlog in the supplementary exam; active backlogs are now 0. This replaces D5." }], "eligible D1 D3 D9"],
 ["dept vs registrar conflict, no correction", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D4", text: "Department office record: Asha Verma, CGPA 6.7." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "insufficient_info D1 D3 D4"],
 ["stated as 'minimum of 7 CGPA'", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office (final): Nexa requires a minimum of 7 CGPA and students must not have any backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 6.98." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "ineligible D1 D3"],
];
it("stress: unseen wording", () => { for (const [n, q, docs, exp] of C) { const all=[...docs, ...fill(30-docs.length)]; const { result, trace } = runCase({ question: q, documents: all }); const got = `${result.decision} ${[...result.evidence].sort().join(" ")}`; const e = exp.split(" "); const want = `${e[0]} ${e.slice(1).sort().join(" ")}`; void trace; expect(got, n).toBe(want); } });
