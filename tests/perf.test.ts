import { expect, it } from "vitest";
import { LAB_CASES } from "../src/engine/cases";
import { runCase } from "../src/engine";

it("judges a 30-record packet fast (warm)", () => {
  for (const c of LAB_CASES) runCase({ question: c.question, documents: c.docs });
  const t = performance.now();
  const N = 100;
  for (let i = 0; i < N; i++) { const c = LAB_CASES[i % LAB_CASES.length]; runCase({ question: c.question, documents: c.docs }); }
  const ms = (performance.now() - t) / N;
  console.log(`avg ${ms.toFixed(2)} ms per packet`);
  expect(ms).toBeLessThan(50);
});
