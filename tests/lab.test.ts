import { describe, expect, it } from "vitest";
import { LAB_CASES, scoreCase } from "../src/engine/cases";
import { runCase } from "../src/engine";

describe("adversarial lab (free-text packets, 30 records each)", () => {
  for (const c of LAB_CASES) {
    it(`${c.id}: ${c.title}`, () => {
      const { result, trace } = runCase({ case_id: c.id, question: c.question, documents: c.docs });
      const score = scoreCase(result, c.expected, c.docs.map((d) => d.id));
      if (score < 100) console.log(c.id, JSON.stringify(result), trace.summary);
      expect(result.decision).toBe(c.expected.decision);
      expect([...result.evidence].sort()).toEqual([...c.expected.evidence].sort());
    });
  }
});
