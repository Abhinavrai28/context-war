export type Operator = ">=" | ">" | "<=" | "<" | "==" | "!=" | "in" | "not_in";

export interface Value {
  text: string;
  number: number | null;
  bool: boolean | null;
}

export interface Criterion {
  attribute: string;
  operator: Operator;
  value: Value;
  values: string[];
  /** The phrase in the document this rule was read from (for the proof trace). */
  quote?: string;
}

export interface Fact {
  attribute: string;
  value: Value;
  quote?: string;
}

export type DocKind = "policy" | "student_record" | "correction" | "message" | "other";

export interface DocExtraction {
  id: string;
  kind: DocKind;
  authority: "official" | "unofficial";
  policy_status: "final" | "draft" | "none";
  /** Company/drive the policy is for; null = general (all drives). */
  drive: string | null;
  /** Does this policy apply to the asked drive? (set by the parser) */
  appliesToDrive?: boolean;
  student: string | null;
  date: string | null;
  supersedes: string[];
  criteria: Criterion[];
  facts: Fact[];
  /** Higher wins between official records of the same attribute. correction 3 > record 2 > provisional 1. */
  rank?: number;
  /** Attributes this record says are not yet known for the student ("result pending"). */
  gaps?: string[];
  /** Revised / amended / updated policy wins a tie against an un-revised one. */
  revised?: boolean;
  /** Human-readable reasons, shown in the UI. */
  notes?: string[];
}

export interface Extraction {
  target_student: string;
  target_drive: string;
  documents: DocExtraction[];
}

export type Decision = "eligible" | "ineligible" | "insufficient_info";

export interface AgentResult {
  decision: Decision;
  evidence: string[];
}

export interface CheckTrace {
  attribute: string;
  rule: string;
  policyId: string;
  status: "pass" | "fail" | "missing" | "conflict" | "uncomparable";
  value?: string;
  factIds: string[];
}

export interface Trace {
  student: string;
  drive: string;
  summary: string;
  checks: CheckTrace[];
  ignored: { id: string; reason: string }[];
  docs: DocExtraction[];
  ms: number;
}

export interface InputDoc {
  id: string;
  raw: Record<string, unknown>;
  /** All fields flattened into one readable text. */
  text: string;
}
