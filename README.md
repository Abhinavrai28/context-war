# Context War: thirty records, five citations, one verdict

**Klymb Vibe Code Hackathon · Problem 1.** An eligibility agent for a fictional campus placement office. Given a question and a packet of short records, it decides whether a student qualifies for a drive and cites the smallest set of records (at most five) that proves the answer.

- **Live:** https://context-war-zeta.vercel.app, with a workbench, an attack lab and API docs on one page
- **Repo:** https://github.com/Abhinavrai28/context-war
- **Endpoint:** `POST https://context-war-zeta.vercel.app/api/context-war`
- **Deployed commit:** see [Deployment](#deployment)

## Why it is different

Most entries put an LLM in the decision path. This one does not.

| | Context War | Typical LLM agent |
|---|---|---|
| API keys / cost | **none** | paid model calls |
| Same input → same answer | **always** | varies run to run |
| Latency per 30-record packet | **~10 ms** | seconds |
| Rate limits / timeouts on judge day | **none** | possible |
| Explains each verdict | **rule-by-rule proof, with quotes** | free text |
| Output always valid | **guaranteed** (sanitiser) | depends on parsing |

A rule-based reader turns prose (or structured fields) into facts. A small judge then applies the placement office's authority rules. Every verdict can be traced to the sentence it came from.

## How it decides

1. **Read.** Each record is classified as a policy (final/draft), an official record, a correction, an unofficial message, or noise. It is then mined for rules (`CGPA ≥ 7.0`, `zero active backlogs`, branch lists, 10th/12th %, attendance, batch, already-placed, disciplinary, registration, gap years) and facts (`CGPA 7.2`, `no active backlogs`, …). `src/engine/parse.ts`
2. **Rank authority.** Official beats unofficial. Final beats draft. A revised or later-dated policy beats the original. Drive-specific beats general. Correction > record > provisional record. Anything an official document says it replaces is dropped. `src/engine/resolve.ts`
3. **Judge.** Each rule is tested against the strongest surviving fact. One proven failure means `ineligible`. Otherwise, a missing fact or an equal-rank conflict means `insufficient_info`. Otherwise `eligible`.
4. **Cite.** Following the organisers' FAQ: eligible = policy + the record proving each rule; ineligible = policy + the one record proving the disqualifier; missing = policy + the official notice showing the gap ("result pending", "CGPA not yet declared"), or the policy alone; conflict = policy + both records (one reason only, never both); conflicting values that lead to the same outcome (both pass / both fail) are decided, citing policy + either record; a partial amendment that decides the case is cited with its original; only a draft = the draft.
4. **Cite the minimum.**
   - Ineligible: the policy plus the one failing fact.
   - Eligible: each rule's policy plus each fact's record.
   - Insufficient: the policy plus the conflicting records.
   - A sanitiser guarantees 1–5 distinct, known IDs, even if a rule throws.

Traps it handles: drafts with stricter cutoffs, superseded "final" policies, WhatsApp/hearsay/self-declared claims, corrections that only cite a record ID ("the CGPA in R3 should read 6.7"), corrigenda that change one rule and keep the rest, drafts that try to revise a final policy, dated chains of corrections, two students with the same first name, shared reports listing several students, policies for other companies, provisional vs final transcripts, "above 7.0" vs "at least 7.0".

## Inputs and outputs

The organisers did not publish exact field names, so the endpoint accepts every common shape:

```jsonc
// POST /api/context-war
{
  "case_id": "demo",            // or caseId / id
  "question": "Does Asha Verma qualify for the Nexa campus drive?",
  "documents": [                // array of objects (any fields) or strings,
    { "id": "D1", "text": "Placement Office — FINAL eligibility policy for Nexa: CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "DRAFT: Nexa may require a minimum CGPA of 7.5." },
    { "id": "D3", "text": "Registrar transcript: Asha Verma, CGPA 7.2." },
    { "id": "D5", "text": "Exam cell: Asha Verma has no active backlogs." }
  ]                             // …or a map: { "D1": "text", "D2": { ... } }
}
```

```json
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

- `case_id` is echoed from the request, as in the organisers' sample reply.
- `decision` is one of `eligible`, `ineligible`, `insufficient_info`.
- `evidence` is 1–5 distinct IDs from the packet.
- Each document's id can come from `id`, `doc_id`, `document_id` or `docId`. Fields like `type`, `status`, `source` and `date` are used when present.
- Malformed input returns `400 { "error": "..." }`.
- Add `?explain=1` to get the full proof trace (used by the UI).
- `GET /api/context-war` returns the schema.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 49 tests: 20 attack-lab packets, 26 blind/regression/organiser-FAQ packets, 24 unseen-wording stress packets, latency
npm run typecheck && npm run lint && npm run build
```

No environment variables or keys are needed.

## Project layout

```
src/engine/normalize.ts   input shapes → InputDoc (+ flattening of structured fields)
src/engine/lexicon.ts     vocabulary: branches, authority words, draft/correction markers
src/engine/parse.ts       keyless reader: classification, rules, facts, aliases, supersession
src/engine/resolve.ts     the judge: authority ranking, conflicts, minimal evidence, proof trace
src/engine/cases.ts       the attack lab (fictional packets) + official scoring formula
src/app/api/context-war   the HTTP endpoint
src/components            workbench + lab UI
tests/                    vitest suites
```

## Deployment

Deployed on Vercel from the `main` branch of this repository; every push redeploys. **Deployed commit:** the latest commit on `main` (first live deploy: `3abaaf1`). Vercel shows the exact hash on each deployment.

Live check before submission: all 20 attack-lab packets scored 100/100 against `https://context-war-zeta.vercel.app/api/context-war` under the official formula.

## Disclosure

- Scaffolded with `create-next-app` (Next.js 16, React 19). `AGENTS.md` is generated by Next.js.
- All code was written during the hackathon window (18–20 Dec 2026) with Claude Code (Claude Opus 5.5). An early prototype used the Claude API to extract facts. It was replaced by the keyless engine before submission. See `PROMPTS.md`.
- All names, companies and records are fictional. The repo contains no API keys or personal data.
