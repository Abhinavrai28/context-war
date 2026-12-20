/** Vocabulary the parser recognises. Kept in one place so it is easy to extend and audit. */

export const NUMBER_WORDS: Record<string, number> = {
  no: 0, zero: 0, nil: 0, none: 0, nill: 0, a: 1, an: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

export const toCount = (s: string): number | null => {
  const t = s.toLowerCase().trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  return t in NUMBER_WORDS ? NUMBER_WORDS[t] : null;
};

export const COUNT = String.raw`(\d+|no|zero|nil|nill|none|a|an|one|single|two|three|four|five|six)`;
export const BACKLOG = String.raw`(?:backlogs?|arrears?|kts?|atkts?|back[- ]papers?|supplementar(?:y|ies)|re-?appears?)`;
export const ACTIVE = String.raw`(?:active|current|pending|standing|live|outstanding|existing|open|uncleared|unresolved|ongoing)`;
export const CGPA = String.raw`(?:c\.?\s?g\.?\s?p\.?\s?a\.?|\bgpa\b|\bcpi\b|grade point average|cumulative grade)`;

/** [pattern, canonical code] */
// Short upper-case codes are matched case-sensitively ("IT" the branch, not "it" the word);
// full names case-insensitively.
const B = (codes: string, names: string, code: string): [RegExp, RegExp | null, string] => [
  new RegExp(String.raw`\b(?:${codes})\b`),
  names ? new RegExp(String.raw`\b(?:${names})\b`, "i") : null,
  code,
];
export const BRANCHES: [RegExp, RegExp | null, string][] = [
  B("CSE|CS|COMPS", String.raw`cse|computer science(?: (?:and|&) engineering)?|computer engineering|computer sci\w*`, "CSE"),
  B("IT", "information technology", "IT"),
  B("ECE|EC|ETC|EXTC|ENTC", String.raw`ece|electronics (?:and|&) (?:tele)?communications?(?: engineering)?|electronics(?: engineering)?`, "ECE"),
  B("EEE|EE", String.raw`eee|electrical(?: (?:and|&) electronics)?(?: engineering)?`, "EEE"),
  B("ME|MECH", String.raw`mech(?:anical)?(?: engineering)?`, "ME"),
  B("CE|CIVIL", String.raw`civil(?: engineering)?`, "CIVIL"),
  B("CHE|CHEM", String.raw`chemical(?: engineering)?`, "CHEM"),
  B(String.raw`AI\s?&\s?DS|AIDS|AI-DS`, String.raw`artificial intelligence (?:and|&) data science`, "AIDS"),
  B(String.raw`AIML|AI\s?&\s?ML|AI-ML`, String.raw`artificial intelligence (?:and|&) machine learning`, "AIML"),
  B("BT", String.raw`biotech(?:nology)?`, "BIOTECH"),
  B("DS", "data science", "DS"),
  B("MBA", "", "MBA"),
  B("MCA", "", "MCA"),
  B("BCA", "", "BCA"),
];

export function findBranches(text: string): string[] {
  const hits: { code: string; at: number }[] = [];
  for (const [codes, names, code] of BRANCHES) {
    const m1 = codes.exec(text);
    const m2 = names ? names.exec(text) : null;
    const at = Math.min(m1 ? m1.index : Infinity, m2 ? m2.index : Infinity);
    if (at !== Infinity) hits.push({ code, at });
  }
  // "Electronics and Communication" also contains "electronics": keep unique codes in text order.
  return [...new Set(hits.sort((a, b) => a.at - b.at).map((h) => h.code))];
}

export const OFFICIAL_SOURCE = /\b(placement (?:office|cell|team|department|committee|coordinator|officer)|training (?:and|&) placement|t\s?&\s?p\b|tpo\b|cdc\b|career development (?:centre|center|cell)|registrar|exam(?:ination)?s? (?:cell|branch|section|office|department|controller)|controller of examinations|coe\b|academic (?:office|section|cell|records)|dean|hod\b|head of department|department office|university|college office|administration|admin office|erp|student information system|sis\b|official)\b/i;

export const CASUAL = /\b(whatsapp|telegram|instagram|discord|slack|group chat|groupchat|chat|dm\b|forwarded|fwd:|fw:|rumou?rs?|i heard|heard (?:that|it)|apparently|someone said|somebody said|people are saying|word is|grapevine|bro\b|bhai\b|yaar\b|lol\b|guys\b|dude|omg|pls\b|plz\b|unconfirmed|unverified|not official|unofficial|hearsay|gossip|i think|i guess|probably|seems like|told me|my friend|a friend|a senior|senior said|seniors? (?:told|said)|classmate|batchmate|claims? (?:that|to|she|he)|self[- ]?(?:reported|declared|claimed|attested|declaration|certified|assessment)|declare that i (?:have|am|do)|i (?:have|had) (?:no|zero|cleared)|student(?:'s)? (?:declaration|undertaking)|undertaking (?:given|signed) by (?:the )?student|according to (?:a |my )?(?:friend|senior|student|classmate)|just saw|trust me|100% sure|don'?t worry|chill)\b|!!|\?\?/i;

export const MESSAGE_TYPE = /\b(message|msg|chat|whatsapp|telegram|sms|text|forward|rumou?r|post|comment|social|tweet|dm|hearsay|gossip|informal|student (?:note|claim|message)|self[- ]?declaration|email from student)\b/i;

export const CORRECTION_WORDS = /\b(correction|corrected|correcting|corrigendum|erratum|errata|amended|amendment|rectif\w+|revised (?:record|transcript|marksheet|mark sheet|grade|grades|cgpa|result|results|data|entry)|re-?evaluation|revaluation|re-?totall?ing|updated (?:record|transcript|cgpa|result|results|backlog|data|entry|status)|should read|stands corrected|has been (?:updated|corrected|revised)|is hereby (?:corrected|updated|amended)|data[- ]entry error|clerical error|typo|typographical|was (?:incorrectly|wrongly|erroneously) (?:recorded|entered|listed|shown)|incorrect(?:ly)? (?:recorded|entered|listed)|error in (?:the )?(?:record|entry|data))\b/i;

export const POLICY_WORDS = /\b(eligib\w*|criteria|criterion|requirements?|required|requires?|must (?:have|be|not|hold|maintain)|minimum|min\.|at least|cut-?offs?|threshold|not allowed|are allowed|is allowed|permitted|can apply|may apply|cannot apply|can'?t apply|open to|open only|applicable to|qualif\w+|should have|need(?:s)? to have|policy|rules?)\b/i;

export const DRAFT_WORDS = /\b(draft|proposed|proposal|tentative|under review|for discussion|discussion only|not (?:yet )?final(?:i[sz]ed)?|pending approval|subject to approval|awaiting approval|not (?:yet )?approved|preliminary|working version|to be confirmed|tbc|internal review|consultation)\b/i;
export const FINAL_WORDS = /\b(final|finali[sz]ed|approved|ratified|confirmed|effective|official|binding|in force)\b/i;
export const REVISED_WORDS = /\b(revised|revision|updated|amended|amendment|addendum|corrigendum|supersed\w+|replaces?|replacing|in place of|overrides?|latest)\b/i;
export const PROVISIONAL_WORDS = /\b(provisional|interim|tentative|unverified|pending verification|mid-?sem(?:ester)?|partial|estimated|expected|predicted)\b/i;

export const SUPERSEDE_VERBS = /(replac|supersed|correct|amend|updat|overrid|revok|withdr|cancel|void|invalid|obsolete|outdated|in place of|instead of|finali[sz]|errat|rescind|nullif|no longer (?:valid|applies|applicable|in force)|disregard|ignore|stands? corrected|revis)/i;

export const GENERAL_POLICY = /\b(all (?:campus |placement )?(?:drives|companies|recruiters|employers|placements)|every (?:drive|company|recruiter)|any (?:drive|company)|general (?:placement )?(?:policy|rules?|eligibility)|institute[- ]wide|college[- ]wide|across all)\b/i;

export const STOP_NAMES = new Set(
  ("does do did is are was were can could will would should shall has have had may might must the a an for of in on to at by with from and or not no yes " +
    "drive drives campus placement placements recruitment hiring eligible eligibility qualify qualifies qualified ineligible cgpa gpa student students company role job " +
    "i we you he she they it please check whether if who what which based according policy determine sde intern internship offer final draft official record records " +
    "correction notice circular update memo email message chat whatsapp registrar exam cell office department university college dean tpo hod placement " +
    "backlog backlogs active zero none nil minimum maximum required requirement requirements criteria rule rules note dear hi hello hey team all any " +
    "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec " +
    "monday tuesday wednesday thursday friday saturday sunday b tech btech m mtech be me mca mba cse it ece eee civil mechanical engineering science computer " +
    "this that these those there here our your their his her its batch class year semester sem transcript marksheet report status data entry subject").split(/\s+/),
);
