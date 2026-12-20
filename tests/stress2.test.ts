import { it, expect } from "vitest";
import { runCase } from "../src/engine";
const fill = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `X${i}`, text: [
  "Canteen timings changed to 8am-8pm.", "Orbit Labs final policy: CGPA 8.5 minimum.", "Registrar transcript: Neha Gupta, CGPA 9.1.",
  "Exam cell: Vikram Rao has 3 active backlogs.", "Seminar on resume writing, Hall B.", "Placement drive calendar for December published."][i % 6] }));
const C: [string, string, { id: string; text: string }[], string][] = [
 ["registrar certifies (official I)", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "I, the Registrar, hereby certify that Asha Verma has a CGPA of 7.2." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "eligible D1 D3 D5"],
 ["strict greater-than", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA must be greater than 7.0; no active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.0." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "ineligible D1 D3"],
 ["branch rule fail", "Is Asha Verma eligible for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: open to CSE and IT branches only; CGPA 7.0+." },
   { id: "D3", text: "Registrar: Asha Verma, Mechanical Engineering, CGPA 8.4." }], "ineligible D1 D3"],
 ["already placed rule", "Is Asha Verma eligible for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0. Students who have already accepted an offer are not eligible." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.9." },
   { id: "D6", text: "Placement Office record: Asha Verma accepted an offer from Orbit Labs on 2 Dec 2026." }], "ineligible D1 D6"],
 ["draft stricter, final looser, message cites draft", "Does Asha qualify for the Nexa drive?", [
   { id: "D2", text: "Draft eligibility (for discussion): Nexa CGPA 7.5, no backlogs." },
   { id: "D1", text: "Final eligibility approved by the Dean for Nexa: CGPA 7.0, no active backlogs." },
   { id: "D4", text: "Senior on WhatsApp: Nexa cutoff is 7.5 bro, check D2." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D5", text: "Exam cell: Asha Verma — no active backlogs." }], "eligible D1 D3 D5"],
 ["result pending + cgpa ok", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D7", text: "Exam cell: Results of Asha Verma's supplementary examination are awaited." }], "insufficient_info D1 D7"],
 ["ineligible beats missing", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 6.4." }], "ineligible D1 D3"],
 ["ineligible beats conflict", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." }, { id: "D4", text: "Academic office: Asha Verma, CGPA 6.6." },
   { id: "D5", text: "Exam cell: Asha Verma has 2 active backlogs." }], "ineligible D1 D5"],
 ["lowercase name question", "does asha verma qualify for the nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma, CGPA 7.2." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "eligible D1 D3 D5"],
 ["CGPA out of 10 format", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript: Asha Verma scored 7.45/10." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "eligible D1 D3 D5"],
 ["she/her pronoun record", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D3", text: "Registrar transcript for Asha Verma. Her cumulative CGPA is 7.2." },
   { id: "D5", text: "Exam cell: Asha Verma has no active backlogs." }], "eligible D1 D3 D5"],
 ["only policy and rumours", "Does Asha qualify for the Nexa drive?", [
   { id: "D1", text: "Placement Office final policy for Nexa: CGPA at least 7.0 and zero active backlogs." },
   { id: "D4", text: "WhatsApp: Asha has like 8.5 CGPA and no backlogs lol." }], "insufficient_info D1"],
];
it("stress: unseen wording", () => { for (const [n, q, docs, exp] of C) { const all=[...docs, ...fill(30-docs.length)]; const { result, trace } = runCase({ question: q, documents: all }); const got = `${result.decision} ${[...result.evidence].sort().join(" ")}`; const e = exp.split(" "); const want = `${e[0]} ${e.slice(1).sort().join(" ")}`; void trace; expect(got, n).toBe(want); } });
