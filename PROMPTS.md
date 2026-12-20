# AI-usage log

Built with **Claude Code (Claude Opus 5.5)** in one conversation during the hackathon window. This is a redacted, condensed log of how the solution was steered, tested and revised. Personal details and credentials are removed. Quotes are the builder's own prompts, lightly trimmed.

---

### 1. Problem intake
> *(pasted the full Problem 1 brief: Context War, the demo case, scoring formula, required output)*

- **Steering:** asked Claude to build it *outside* my other project's repo, so nothing mixes with unrelated work.
- **Decision (mine):** chose a hybrid design. An LLM extracts facts; plain code decides.
- **Result:** v1 was a Node/Express service with a Claude-API extractor and a deterministic judge (`resolve.ts`), with 27 tests using a stubbed model.

### 2. Live test blocked → rethink
> "Signed in, run it" → the SDK found no credentials.
> "I don't want to use or share my Anthropic API key, find alternate."

- **Revision:** dropped the LLM from the decision path entirely. Claude proposed a keyless, rule-based reader.
- I accepted it because it also removes cost, latency, rate limits and run-to-run variance on judge day.

### 3. Hackathon constraints
> "This is by klymb.ai … public GitHub repo, live deployed URL, PROMPTS.md … 1000+ people are participating … make mine different."

- **Research:** Claude read the hackathon pages. Finding: the exact request schema and test packets are **not published**.
- **Steering:**
  - make the endpoint accept every reasonable input shape (`case_id`/`caseId`, arrays or id→text maps, any document fields);
  - make it impossible to return an invalid response (sanitiser);
  - differentiate on determinism, explainability and a live "attack lab" judges can run themselves.

### 4. Building the reader and judge
- **Reader:** classification (policy / record / correction / message / noise), rule and fact extraction, draft detection that ignores "replaces the earlier draft", roll-number aliases, splitting shared reports per student, supersession via "corrects D3"-style references.
- **Judge:** authority ranking (correction > record > provisional; final > draft; revised/later > original; drive-specific > general), conflict detection, minimal citations.

### 5. Test, find failures, fix
- **Attack lab:** wrote 20 adversarial packets (30 records each), mirroring the brief's traps: drafts, rumours, self-claims, corrections both ways, missing data, conflicts, flips, branch rules, already-placed, structured JSON, other-company policy, provisional transcript, "above" vs "at least".
- **First run: 19/20.** Failure: *"CGPA was entered incorrectly; it is corrected from 7.2 to 6.8"*. The number sat in a different clause from the word "CGPA". **Fix:** look past the clause boundary for corrections.
- **Blind packets:** to avoid overfitting to my own wording, added 7 packets in unseen styles:
  - pipe-separated templates with `≥` and `Active backlogs: 0`
  - a correction that only cites the record ID
  - a student's email
  - dated correction chains
  - 10th/12th % rules
  - an id→text map
  - garbage input
- **Revisions from this round:** added the `Backlogs: 0` policy form, and corrections-by-reference inherit the referenced record's student.
- **Result: 27/27.**
- **Honesty check:** the hero first claimed "<5 ms". A benchmark measured ~10 ms per packet, so the claim was corrected.

### 6. Build and polish
- `next build` rejected `runtime`/`dynamic` route config under Next 16 cache components. Removed them.
- ESLint flagged `setState` inside an effect. Refactored to an async callback.
- **UI direction:** editorial "evidence dossier". Serif display type, paper texture, a single vermilion accent for citations. Drafts are struck through and rumours hatched, so the reasoning is visible at a glance.

### 7. Deploy and verify live
> "Done, here's the URL" → no links had come through, and the repo had no remote yet; asked again.

- Published via GitHub Desktop and imported into Vercel.
- **Live checks:**
  - `GET /api/context-war` returns the schema.
  - Malformed input returns 400.
  - The demo returns `eligible` with `D1, D3, D5` in about 0.3 s, network included.
  - All 20 attack-lab packets score **100/100** against the deployed URL.
- Wired the real repo and live links into the page and README.

### 8. Final from-scratch review
> "Review everything from scratch … find anything you don't like and fix it."

Probed the engine with new adversarial wording. It found **six real bugs**, all fixed, each now covered by a regression test:

1. **Question parsing:** questions beginning with a capitalised "Does/Is/Can…" missed the name pattern. Matching then fell back to first name only, which worked so far by luck. Full names now parse for every tested wording, and a trailing "." no longer sticks to the drive name.
2. **Name collisions:** "Asha Rao" was mixed up with "Asha Verma". Matching is now full-name aware.
3. **Misclassified record:** a student record containing the word "requirement" was read as a policy. Records that name the student are no longer policies by wording alone.
4. **Draft supersession:** a draft "proposed revision to D1" could cancel the final policy. Now only corrections and final policies can replace documents.
5. **Corrigenda:** a corrigendum that changed only the CGPA cutoff dropped the original policy's backlog rule. Rules a corrigendum doesn't restate now stay in force.
6. **Company suffixes:** "Nexa Technologies" could match "Orbit Technologies" through the generic suffix. Drives now match on distinctive words only.

**Result:** 35/35 tests pass. Typecheck, lint and build are clean. Re-verified live after deploy.

### 9. Align with the organisers' FAQ
> The organisers added a sample request and reply, plus which records to cite for each decision. "Is it related with my project or should I have to change anything?"

Compared the new answers with the engine and found two gaps:

1. **Missing-record citations.** The FAQ says to cite the policy plus any record that shows the gap, such as a "result pending" notice, and the policy alone only when nothing mentions the gap. The engine cited the policy alone. The reader now detects gap notices about the student ("result pending", "CGPA not yet declared", "under revaluation"). It ignores counts like "no backlogs pending", and the judge cites those notices.
2. **`case_id` echo.** The sample reply includes `case_id`. The endpoint now echoes it; it is ignored for scoring but matches the sample.

Five FAQ tests added: gap notice cited, no notice → policy alone, "no backlogs pending" stays a count, conflict → policy + both records, "not declared" CGPA. **40/40 pass.** The FAQ timing is 100 sequential requests at 30 s each; the engine answers in about 10 ms with no external calls, so there is ample headroom.

### 10. Apply the founder's clarifications
> The founder answered four edge cases in the participants' group: (1) both values pass → eligible, both fail → ineligible, cite the policy and either record; (2) insufficient_info: cite the policy plus either the gap notice or both conflicting records, since one reason is enough; (3) cite both if the amended clause affects the decision; (4) only a draft → insufficient_info, cite the draft.

1. **Same-outcome conflicts.** The engine called every equal-authority conflict `insufficient_info`. Now, if the conflicting values all pass or all fail the rule, it decides and cites one record. A conflict across the cutoff stays `insufficient_info`.
2. **One reason.** Already true. Gap citations are now capped at one notice.
3. **Amendments.** When the deciding rule comes from a partial amendment (a corrigendum changing one clause), the original policy is cited too. A full restatement that replaces every rule still cites only the new policy. This keeps the earlier "revised policy supersedes" lab case correct.
4. **Draft only.** Already true; a test now pins it.

Seven tests added. **47/47 pass.** Typecheck, lint and build are clean.

### 11. Final adversarial pass (engine + judge's-eye UI)
> "Check everything like a top 0.1% engineer; fix anything, minor to major, that could lose."

Wrote 24 new packets in wording the engine had never seen: T&P-cell style, table rows, roll-number-only records, dated errata, "x/10" CGPAs, lowercase questions, self-declaration forms, cleared backlogs. **7 failed.** All are fixed and kept as permanent stress tests:

1. A correction citing "D3" was read as CGPA **3**. Numbers glued to letters (IDs, ordinals) are no longer values.
2. "58% in Class 12 and 82% in Class 10" bound 82 to Class 12. The number-before-subject reading now wins.
3. A student's self-declaration form counted as official. First-person declarations are now unofficial, while "I, the Registrar, certify…" stays official.
4. "Cleared her backlog…; active backlogs are now 0" wasn't parsed. Reversed word order and multi-word links are now handled.
5. "Mechanical Engineering" in a record wasn't seen as a branch.
6. An all-lowercase question lost the student and drive. Proper nouns are restored from the packet.
7. "Scored 7.45/10" with no "CGPA" word wasn't read as a CGPA.

**UI:** below 1080 px (small laptops, tablets, phones) the verdict panel sat under all 30 records, so a judge had to scroll past them to see the answer. It now comes first in stacked layouts.

**Result:** 49/49 tests pass. Typecheck, lint and build are clean.

---

**Verification commands** (all passing at submission): `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
