import { InputError, runCase } from "@/engine";


const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
};

/**
 * POST /api/context-war
 * Body: { case_id, question, documents }  ->  { case_id, decision, evidence }
 * Add ?explain=1 to also receive the proof trace (used by the web UI).
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "body must be valid JSON" }, { status: 400, headers: CORS });
  }
  try {
    const { result, trace } = runCase(body);
    const explain = new URL(request.url).searchParams.get("explain");
    // Echo case_id like the brief's sample reply: { case_id, decision, evidence }.
    const b = (body ?? {}) as Record<string, unknown>;
    const cid = b.case_id ?? b.caseId ?? b.case ?? b.id;
    const reply = cid !== undefined && cid !== null && typeof cid !== "object" ? { case_id: cid, ...result } : result;
    return Response.json(explain ? { ...reply, trace } : reply, { headers: CORS });
  } catch (err) {
    if (err instanceof InputError) return Response.json({ error: err.message }, { status: 400, headers: CORS });
    return Response.json({ error: "internal error" }, { status: 500, headers: CORS });
  }
}

export async function GET() {
  return Response.json(
    {
      endpoint: "POST /api/context-war",
      request: { case_id: "string", question: "string", documents: "[{ id, text, ...any fields }] or { id: text }" },
      response: { case_id: "echoed from the request", decision: "eligible | ineligible | insufficient_info", evidence: "1-5 distinct document ids" },
    },
    { headers: CORS },
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
