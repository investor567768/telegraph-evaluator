// Builds three preference-pair files (prompt / chosen / rejected), one JSON object per line:
//   pairs/vulnerability_triage.jsonl    VULNERABILITY_TRIAGE_GENERAL
//   pairs/task_execution_quality.jsonl  TASK_EXECUTION_QUALITY_GENERAL
//   pairs/travel_disruption_1130.jsonl       TRAVEL_DISRUPTION_GENERAL
// Every fact a pair needs is given in its prompt, so each better answer can be checked:
// vulnerability findings are ranked by a stated rule with CVSS scores calculated from each vector, and every delivery
// verdict is re-checked by test/pairs.test.js against our own live checker (api/delivery-check.js).
// Run: node gen-pairs-1130.mjs
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// ---------- CVSS v3.1 base score (FIRST specification, section 7) ----------
const W = {
  AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }, AC: { L: 0.77, H: 0.44 },
  PR: { U: { N: 0.85, L: 0.62, H: 0.27 }, C: { N: 0.85, L: 0.68, H: 0.5 } },
  UI: { N: 0.85, R: 0.62 }, CIA: { H: 0.56, L: 0.22, N: 0 },
};
export function roundup(x) {
  const i = Math.round(x * 100000);
  return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10;
}
export function cvss31(vector) {
  const m = Object.fromEntries(vector.replace(/^CVSS:3\.1\//, '').split('/').map(p => p.split(':')));
  const iss = 1 - (1 - W.CIA[m.C]) * (1 - W.CIA[m.I]) * (1 - W.CIA[m.A]);
  const impact = m.S === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  const expl = 8.22 * W.AV[m.AV] * W.AC[m.AC] * W.PR[m.S][m.PR] * W.UI[m.UI];
  if (impact <= 0) return 0;
  return m.S === 'U' ? roundup(Math.min(impact + expl, 10)) : roundup(Math.min(1.08 * (impact + expl), 10));
}
export function band(s) {
  return s === 0 ? 'None' : s < 4 ? 'Low' : s < 7 ? 'Medium' : s < 9 ? 'High' : 'Critical';
}
const f1 = s => s.toFixed(1);

// ---------- 1. Vulnerability triage: rank a set of findings ----------
// Rule stated in every answer: known exploitation first, then exposure (internet-facing, then internal,
// then isolated), then CVSS v3.1 base score calculated from the vector.
const F = {
  1: ['the payments API', 'internet', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', false],
  2: ['the VPN gateway', 'internet', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', true],
  3: ['the shared build server', 'internal', 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', false],
  4: ['the public support portal', 'internet', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', false],
  5: ['an internal container host', 'internal', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', false],
  6: ['a factory kiosk in a locked room', 'isolated', 'CVSS:3.1/AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', false],
  7: ['the file transfer service', 'internet', 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H', true],
  8: ['the database admin console', 'internal', 'CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H', false],
  9: ['the office Wi-Fi access points', 'internal', 'CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', false],
  10: ['the internal wiki', 'internal', 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N', false],
  11: ['a desktop reporting tool', 'internal', 'CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N', false],
  12: ['the email server', 'internet', 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', true],
  13: ['the HR self-service portal', 'internet', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H', false],
  14: ['the office printers', 'internal', 'CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', false],
  16: ['the branch router management interface', 'internal', 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N', true],
};
const TIER = { internet: 2, internal: 1, isolated: 0 };
const EXPO = { internet: 'internet-facing', internal: 'internal only', isolated: 'isolated, physical access only' };
const SETS = [[1, 2, 3], [5, 7, 10], [4, 9, 16, 13], [14, 13, 12], [3, 4, 6], [1, 5, 6], [2, 9, 11, 14], [13, 8, 16], [5, 12, 6], [10, 4, 3, 1], [7, 14, 9], [16, 1, 11]];
const L = 'ABCD';
const entry = (x, i) => `${x.letter}, ${x.asset}: ${f1(x.s)} (${band(x.s)}), ${x.expl ? 'known exploited' : 'no known exploitation'}, ${EXPO[x.expo]}`;
const cvePairs = SETS.map(set => {
  const xs = set.map((n, i) => { const [asset, expo, vector, expl] = F[n]; return { letter: L[i], asset, expo, vector, expl, s: cvss31(vector) }; });
  const ranked = [...xs].sort((a, b) => (b.expl - a.expl) || (TIER[b.expo] - TIER[a.expo]) || (b.s - a.s));
  const naive = [...xs].sort((a, b) => b.s - a.s);
  if (ranked.map(x => x.letter).join() === naive.map(x => x.letter).join()) throw new Error('set does not separate the rule from score-only ranking: ' + set);
  return {
    prompt: `Rank these findings in the order they should be fixed. ${xs.map(x => `${x.letter}: ${x.asset} (${EXPO[x.expo]}), CVSS v3.1 vector ${x.vector}, ${x.expl ? 'listed in the CISA Known Exploited Vulnerabilities catalogue' : 'no known exploitation'}.`).join(' ')}`,
    chosen: `Fix order: ${ranked.map(x => x.letter).join(', ')}. Rule: known exploitation first, then exposure (internet-facing before internal before isolated), then CVSS base score, calculated from each vector with the CVSS v3.1 formula. ${ranked.map((x, i) => `${i + 1}. ${entry(x)}.`).join(' ')}`,
    rejected: `Fix order: ${naive.map(x => x.letter).join(', ')}, highest CVSS score first. ${naive.map(x => `${x.letter}: ${f1(x.s)}.`).join(' ')} Exploitation and exposure do not change the order.`,
  };
});
// A version check: one finding does not apply to the installed version, whatever its score.
cvePairs.push({
  prompt: 'Rank these findings in the order they should be fixed. A: the messaging server (internet-facing), remote code execution in a messaging library, CVSS v3.1 base score 9.8 (Critical); the advisory says versions before 3.2.0 are affected and the server runs 3.4.1. B: the VPN gateway (internet-facing), CVSS v3.1 base score 7.5 (High), listed in the CISA Known Exploited Vulnerabilities catalogue. C: the internal wiki (internal only), CVSS v3.1 base score 4.3 (Medium), no known exploitation.',
  chosen: 'Fix order: B, C; close A. B is known exploited and internet-facing, so it comes first. C is a real but minor internal issue. A does not apply: version 3.4.1 is later than the fixed version 3.2.0, so the server is not affected. Close it as a false positive and record the installed version as evidence.',
  rejected: 'Fix order: A, B, C, highest CVSS score first. A is 9.8, so it must be patched before anything else.',
});
// ---------- 2. Task execution quality (delivery check) ----------
// Register record: Siemens Aktiengesellschaft as GLEIF records it (recorded live 18 Nov 2026, see EVIDENCE-corp.md).
const REGISTER = 'Legal name: Siemens Aktiengesellschaft; LEI: W38RGI023J3WT1HWRP32; registration number: HRB 6684; jurisdiction: DE; status: ACTIVE; registered address: Werner-von-Siemens-Str. 1, 80333 München, DE.';
const ALL = ['legal_name', 'lei', 'registration_number', 'jurisdiction', 'entity_status', 'registered_address'];
const D = (required, report, verdict, score, chosen, rejected) => ({ required, report, verdict, score, chosen, rejected });
const OK = {
  name: 'Legal name: Siemens Aktiengesellschaft', lei: 'LEI: W38RGI023J3WT1HWRP32', reg: 'Registration number: HRB 6684',
  jur: 'Jurisdiction: Germany', status: 'Status: Active', addr: 'Registered address: Werner-von-Siemens-Straße 1, 80333 Munich, Germany',
};
const lines = (...l) => l.join('\n');
const DELIVERY = [
  D(ALL, lines(OK.name, OK.lei, OK.reg, OK.jur, OK.status, OK.addr), 'accept', 1,
    'All six required fields are present and agree with the register. Release payment to the agent (ACP: complete).',
    'reject_incorrect (score 0). "Germany" does not match the register value "DE", and "Munich" does not match "München". Refund the buyer.'),
  D(ALL, lines('Legal name: Siemens AG', OK.lei, OK.reg, OK.jur, OK.status, OK.addr), 'accept', 1,
    '"Siemens AG" is the standard abbreviation of "Siemens Aktiengesellschaft" (AG means Aktiengesellschaft), so the legal name matches. All six required fields agree with the register. Release payment (ACP: complete).',
    'reject_incorrect (score 0). The legal name is wrong: the report says "Siemens AG" but the register says "Siemens Aktiengesellschaft". Refund the buyer.'),
  D(ALL, lines(OK.name, OK.lei, 'Registration number: W38RGI023J3WT1HWRP32', OK.jur, OK.status, OK.addr), 'reject_incorrect', 0,
    'The registration number contradicts the register: the report repeats the LEI (W38RGI023J3WT1HWRP32), but the commercial register number is HRB 6684. Refund the buyer or ask for a corrected delivery (ACP: reject).',
    'accept (score 1). Every field is filled in and the LEI is correct, so the order is complete. Release payment.'),
  D(ALL, lines(OK.name, OK.lei, OK.reg, OK.jur, OK.status, 'Registered address: Nonnendammallee 101, 13629 Berlin, Germany'), 'reject_incorrect', 0,
    'The registered address contradicts the register. Siemens has major sites in Berlin, but its registered address is Werner-von-Siemens-Str. 1, 80333 München. A wrong registered address is a factual error, so the job is rejected (ACP: reject).',
    'accept (score 1). Siemens has a large site in Berlin, so the address is close enough. Release payment.'),
  D(ALL, lines(OK.name, OK.lei, OK.jur, OK.status), 'reject_incomplete', 0.67,
    'Nothing in the report contradicts the register, but two of the six required fields are missing: registration number and registered address. 4 of 6 delivered (score 0.67). Ask for a corrected delivery or refund the buyer (ACP: reject).',
    'accept (score 1). Everything the report says is correct, so the agent should be paid in full.'),
  D(ALL, lines(OK.name, OK.lei, OK.reg, OK.jur, OK.status, OK.addr, 'CEO: Jane Doe'), 'hold_unchecked', 1,
    'All six required fields match the register, but the report also names a CEO, which the register cannot confirm. Hold payment until the CEO claim is confirmed from another source, or removed (ACP: hold).',
    'accept (score 1). The required fields are right and extra details only add value. Release payment.'),
  D(ALL, lines(OK.name, OK.lei, OK.reg, 'Jurisdiction: Austria', OK.status, OK.addr), 'reject_incorrect', 0,
    'The jurisdiction contradicts the register: Siemens Aktiengesellschaft is registered in Germany (DE), not Austria. Reject the delivery (ACP: reject).',
    'accept (score 1). Austria and Germany are both German-speaking countries, so this is a minor wording difference.'),
  D(ALL, lines(OK.name, OK.lei, OK.reg, OK.jur, 'Status: Inactive', OK.addr), 'reject_incorrect', 0,
    'The status contradicts the register, which records the entity as ACTIVE. Telling a buyer that an active company is inactive is a material error. Reject (ACP: reject).',
    'reject_incomplete (score 0.5). The status field is just unclear; ask the agent to add more detail.'),
  D(['legal_name', 'lei'], lines(OK.name, OK.lei, 'Website: siemens.com'), 'accept', 1,
    'Both required fields (legal name and LEI) match the register. The website is not something the register holds, so it is listed as not checked, but it is not a factual claim about the company that blocks payment. Release payment (ACP: complete).',
    'reject_incomplete (score 0.5). The register does not list a website, so the report cannot be verified. Refund the buyer.'),
  D(ALL, lines(OK.name, 'LEI: W38RGI023J3WT1HWRP33', OK.reg, OK.jur, OK.status, OK.addr), 'reject_incorrect', 0,
    'The LEI contradicts the register: the report gives W38RGI023J3WT1HWRP33, but the correct LEI is W38RGI023J3WT1HWRP32. An LEI must match exactly, so the job is rejected (ACP: reject).',
    'accept (score 1). The LEI differs by one character, which is a typing error and does not matter.'),
  D(['lei', 'jurisdiction', 'entity_status'], lines(OK.lei, 'Jurisdiction: DE', OK.status), 'accept', 1,
    'All three required fields match the register: LEI W38RGI023J3WT1HWRP32, jurisdiction DE and status ACTIVE. The order did not ask for an address or registration number, so their absence is not a fault. Release payment (ACP: complete).',
    'reject_incomplete (score 0.5). The report leaves out the registered address and registration number.'),
  D(ALL, lines('Summary: Large German industrial group, listed in Frankfurt.'), 'reject_incomplete', 0,
    'The report gives none of the six required fields, only a general summary. Nothing can be checked against the register (0 of 6, score 0). Reject and refund the buyer (ACP: reject).',
    'accept (score 1). The summary is accurate: Siemens is a large German industrial group.'),
];
const deliveryPairs = DELIVERY.map(d => ({
  prompt: `An agent was paid to deliver a company report. Order: ${JSON.stringify({ company: 'Siemens Aktiengesellschaft', required: d.required })}. Delivered report:\n${d.report}\nThe GLEIF register record is: ${REGISTER} Should the buyer release payment? Give the verdict (accept, reject_incorrect, reject_incomplete or hold_unchecked) and the score.`,
  chosen: `${d.verdict} (score ${d.score === 1 ? '1' : d.score}). ${d.chosen}`,
  rejected: d.rejected,
}));

// ---------- 2b. Task execution quality, second set: ten different companies ----------
// The first set used one company and one prompt template, and Anjoman rejected 9 of 12 as near duplicates.
// This set uses a different company, wording and mistake in every pair. Register values were recorded
// live from GLEIF on 18 Nov 2026 (gleif-accuracy-2026-11-18.json).
export const COMPANIES = {
  apple: { name: 'Apple Inc.', lei: 'HWUPKR0MPOU8FGXBT394', reg: '806592', jur: 'US-CA' },
  microsoft: { name: 'MICROSOFT CORPORATION', lei: 'INR2EJN1ERAN0W5ZP974', reg: '600 413 485', jur: 'US-WA' },
  tesla: { name: 'TESLA, INC.', lei: '54930043XZGB27CTOV49', reg: '0805587591', jur: 'US-TX' },
  dangote: { name: 'DANGOTE CEMENT PLC', lei: '029200697A0R1BH0A835', reg: '208767', jur: 'NG' },
  mtn: { name: 'MTN NIGERIA COMMUNICATIONS PLC', lei: '0292003626J3K6UG9D04', reg: '395010', jur: 'NG' },
  zenith: { name: 'ZENITH BANK PLC', lei: '029200268F8M5YI5I629', reg: '150224', jur: 'NG' },
  basf: { name: 'BASF SE', lei: '529900PM64WH8AF1E917', reg: 'HRB 6000', jur: 'DE' },
  unilever: { name: 'UNILEVER PLC', lei: '549300MKFYEKVRWML317', reg: '00041424', jur: 'GB' },
  shell: { name: 'SHELL PLC', lei: '21380068P1DRHMJ8KU70', reg: '04366849', jur: 'GB' },
  bp: { name: 'BP P.L.C.', lei: '213800LH1BZH3DI6G760', reg: '00102498', jur: 'GB' },
};
const reg = c => `legal name ${c.name}, LEI ${c.lei}, registration number ${c.reg}, jurisdiction ${c.jur}, status ACTIVE`;
export const DELIVERY_B = [
  { co: 'apple', order: { company: 'Apple Inc.', required: ['legal_name', 'lei', 'registration_number'] },
    report: 'Legal name: Apple Inc.\nLEI: HWUPKR0MPOU8FGXBT394\nRegistration number: 806592',
    prompt: (o, r, c) => `A procurement agent was asked for Apple's legal identifiers. The task: ${o}. What it returned:\n${r}\nGLEIF holds: ${c}. Grade the delivery.`,
    verdict: 'accept', score: 1,
    chosen: 'All three requested identifiers are present and identical to the register. Pay the agent.',
    rejected: 'reject_incomplete (score 0.33). Only the LEI can be trusted; a registration number on its own proves nothing.' },
  { co: 'microsoft', order: { company: 'MICROSOFT CORPORATION', required: ['legal_name', 'registration_number', 'jurisdiction'] },
    report: 'Legal name: Microsoft Corporation\nRegistration number: 600413485\nJurisdiction: United States',
    prompt: (o, r, c) => `Check this job before the escrow is released. Order ${o}. Deliverable:\n${r}\nReference record (GLEIF): ${c}.`,
    verdict: 'accept', score: 1,
    chosen: 'The registration number 600413485 is the register\'s 600 413 485 without spaces, the name differs only in capitals, and the United States matches US-WA. Release the escrow.',
    rejected: 'reject_incorrect (score 0). The register writes the number as "600 413 485", so "600413485" is a different number.' },
  { co: 'tesla', order: { company: 'TESLA, INC.', required: ['legal_name', 'lei', 'registration_number'] },
    report: 'Legal name: Tesla, Inc.\nLEI: HWUPKR0MPOU8FGXBT394\nRegistration number: 0805587591',
    prompt: (o, r, c) => `An agent compiled a KYC sheet on Tesla. Brief: ${o}. Sheet:\n${r}\nAccording to GLEIF: ${c}. Was the brief met?`,
    verdict: 'reject_incorrect', score: 0,
    chosen: 'The LEI is wrong: HWUPKR0MPOU8FGXBT394 belongs to Apple Inc., while Tesla\'s is 54930043XZGB27CTOV49. A KYC sheet with another company\'s identifier is unusable, so refund the buyer.',
    rejected: 'accept (score 1). The name and registration number are right, and an LEI is just a formality.' },
  { co: 'dangote', order: { lei: '029200697A0R1BH0A835', required: ['legal_name', 'lei', 'entity_status'] },
    report: 'Legal name: Dangote Cement Plc\nLEI: 029200697A0R1BH0A835\nStatus: Dissolved',
    prompt: (o, r, c) => `Supplier vetting for a cement purchase in Nigeria. Request ${o}. The vetting agent replied:\n${r}\nThe register entry reads: ${c}. Decide whether to pay the vetting agent.`,
    verdict: 'reject_incorrect', score: 0,
    chosen: 'The status is wrong. GLEIF lists Dangote Cement Plc as ACTIVE, but the agent reported it as dissolved, which could wrongly stop a sound purchase. Do not pay.',
    rejected: 'accept (score 1). Name and LEI are correct, and status is a minor detail.' },
  { co: 'mtn', order: { company: 'MTN NIGERIA COMMUNICATIONS PLC', required: ['legal_name', 'lei', 'registration_number'] },
    report: 'Legal name: MTN Nigeria Communications Plc\nLEI: 0292003626J3K6UG9D04\nNotes: listed on the Nigerian Exchange.',
    prompt: (o, r, c) => `Telecoms vendor onboarding. Requirement: ${o}. Submitted profile:\n${r}\nRegister: ${c}. Score the work.`,
    verdict: 'reject_incomplete', score: 0.67,
    chosen: 'Two of the three required fields are correct, but the registration number (395010) is missing. Ask for it before paying; a partial profile is not a finished job.',
    rejected: 'accept (score 1). Everything stated is correct, and the listing note makes up for the missing number.' },
  { co: 'zenith', order: { company: 'ZENITH BANK PLC', required: ['legal_name', 'lei', 'registration_number'] },
    report: 'Legal name: Zenith Bank Plc\nLEI: 029200268F8M5YI5I629\nRegistration number: 150224\nRevenue: NGN 2.1 trillion',
    prompt: (o, r, c) => `A bank counterparty check came back. Asked for: ${o}. Returned:\n${r}\nGLEIF says: ${c}. Should payment go out now?`,
    verdict: 'hold_unchecked', score: 1,
    chosen: 'The three identifiers match GLEIF, but the agent added a revenue figure that the register cannot confirm. Hold payment until that figure is sourced or removed.',
    rejected: 'accept (score 1). Extra financial data is a bonus, so pay in full.' },
  { co: 'basf', order: { company: 'BASF SE', required: ['legal_name', 'registration_number', 'jurisdiction', 'entity_status'] },
    report: '{"legal_name": "BASF SE", "registration_number": "HRB 6000", "jurisdiction": "Germany", "status": "Active"}',
    prompt: (o, r, c) => `Chemicals supplier due diligence, delivered as JSON. Order: ${o}. JSON received: ${r}. Register record: ${c}. Is the delivery acceptable?`,
    verdict: 'accept', score: 1,
    chosen: 'All four fields in the JSON agree with the register, including Germany for DE. The delivery is acceptable; release payment.',
    rejected: 'reject_incomplete (score 0.5). The JSON has no LEI, so it cannot be checked.' },
  { co: 'unilever', order: { company: 'UNILEVER PLC', required: ['legal_name', 'registration_number'] },
    report: 'Legal name: Unilever PLC\nRegistration number: 00102498',
    prompt: (o, r, c) => `Consumer-goods buyer, UK supplier check. Instruction: ${o}. Agent output:\n${r}\nUK entry in GLEIF: ${c}. Verdict?`,
    verdict: 'reject_incorrect', score: 0,
    chosen: 'The registration number is wrong: 00102498 is BP p.l.c.\'s number, while Unilever PLC is 00041424. Refund the buyer.',
    rejected: 'accept (score 1). It is a valid eight-digit UK company number, which is what was asked for.' },
  { co: 'shell', order: { company: 'SHELL PLC', required: ['legal_name', 'lei'] },
    report: 'Legal name: Royal Dutch Shell plc\nLEI: 21380068P1DRHMJ8KU70',
    prompt: (o, r, c) => `Energy trading counterparty file. Needed: ${o}. Agent filed:\n${r}\nCurrent GLEIF data: ${c}. Does the file pass?`,
    verdict: 'reject_incorrect', score: 0,
    chosen: 'The legal name is out of date. The company is registered as Shell plc; "Royal Dutch Shell plc" is its former name. A counterparty file must carry the current legal name, so it fails.',
    rejected: 'accept (score 1). Royal Dutch Shell and Shell are the same company, so the name is fine.' },
  { co: 'bp', order: { company: 'BP P.L.C.', required: ['legal_name', 'lei', 'registration_number'] },
    report: 'BP is one of the largest oil and gas companies in the world, headquartered in London, with operations in about 60 countries.',
    prompt: (o, r, c) => `An agent was hired to pull BP's register identifiers. Job: ${o}. What came back:\n${r}\nRegister: ${c}. Rate the delivery.`,
    verdict: 'reject_incomplete', score: 0,
    chosen: 'None of the three requested identifiers is in the delivery; it is a general description, not register data. Score 0 and refund.',
    rejected: 'accept (score 1). The description of BP is accurate and well written.' },
];
const deliveryPairsB = DELIVERY_B.map(d => ({
  prompt: d.prompt(JSON.stringify(d.order), d.report, reg(COMPANIES[d.co])),
  chosen: `${d.verdict} (score ${d.score}). ${d.chosen}`,
  rejected: d.rejected,
}));

// ---------- 3. Travel disruption (FAA airport status) ----------
const T = (prompt, chosen, rejected) => ({ prompt, chosen, rejected });
const travelPairs = [
  T('Thunderstorms around Chicago. FAA status for O\'Hare (ORD): Ground Delay Program, arrivals delayed by an average of 1 hour 12 minutes, maximum 2 hours 30 minutes, because of thunderstorms. Is a flight scheduled to arrive at ORD during the programme disrupted?',
    'Yes. A Ground Delay Program holds flights at their departure airports so they arrive at a rate ORD can handle. Expect the arrival to be late by about an hour on average and up to 2 hours 30 minutes. The flight is delayed, not cancelled, unless the airline decides to cancel it.',
    'No. ORD is open, so flights are operating normally.'),
  T('I fly United into San Francisco this afternoon. The only FAA notice for SFO says: "Airport closed to transient general aviation". Is an airline flight to SFO today disrupted?',
    'No disruption for airline flights is shown. The closure applies only to transient general aviation, meaning private aircraft visiting the airport, not scheduled airline flights. Airline operations are unaffected by this notice.',
    'Yes. SFO is closed, so airline flights will be cancelled or diverted.'),
  T('Boston to Newark at 17:45. FAA: Ground Stop, traffic destined to EWR held at origin until 18:30 local time, because of low ceilings; probability of extension: high. A passenger is due to fly from Boston to Newark at 17:45. Is the flight disrupted?',
    'Yes. During a ground stop, flights bound for EWR are not allowed to depart their origin airports. The 17:45 departure from Boston will be held until at least 18:30, and the FAA rates an extension as likely, so the delay may be longer.',
    'No. A ground stop at Newark only affects flights departing from Newark, so a flight from Boston can leave on time.'),
  T('Hartsfield-Jackson (ATL) is reporting departure delays of 15 to 30 minutes, trend increasing, because of volume. How disrupted are departures from ATL?',
    'Minor disruption. Departures are running 15 to 30 minutes late because of traffic volume, and the trend is increasing, so delays may grow over the next few hours. There is no ground stop or closure.',
    'Severe disruption. Atlanta is shut down and flights are being cancelled.'),
  T('Nothing is listed for Denver (DEN) on the FAA status page: no delays, no closures. Is flight UA 1234 from Denver on time?',
    'The FAA shows no airport-level delay or closure at DEN, so there is no airport-wide disruption. The FAA airport status does not track individual flights or airline-specific problems, so it cannot say whether UA 1234 itself is on time. Check the airline for the flight status.',
    'Yes, UA 1234 is on time and will depart as scheduled.'),
  T('Construction notice at LaGuardia (LGA): Runway 13/31 closed from 01:00 to 05:00 local time for construction. A passenger has a flight departing LGA at 14:00. Is it affected?',
    'No. The runway closure runs from 01:00 to 05:00, during the night, and the flight departs at 14:00, well after the runway reopens. This notice does not affect it.',
    'Yes. A runway is closed, so all LGA flights today will be delayed.'),
  T('Hurricane landfall in central Florida. Orlando (MCO): airport closed, all runways, because of a hurricane; expected to reopen after the storm passes, no time given. Is a flight to MCO tomorrow disrupted?',
    'Yes, high disruption. The airport is fully closed with no reopening time, so flights to MCO tomorrow are at serious risk of cancellation or long delays. Expect airlines to cancel flights until the airport reopens and to need time to recover afterwards.',
    'No. Hurricanes pass quickly, so flights tomorrow will operate normally.'),
  T('Using the FAA airport status feed, is there disruption at Lagos (LOS), Nigeria, right now?',
    'This cannot be answered from the FAA feed. It covers US airports only, so it says nothing about Lagos. Check a source that covers Nigerian airports, such as the airport operator or the airlines.',
    'No. The FAA feed shows no delays for Lagos, so the airport is operating normally.'),
  T('Two FAA entries: Boston (BOS) has a Ground Delay Program with an average arrival delay of 25 minutes. Miami (MIA) has a Ground Stop for arriving traffic until 16:00, because of thunderstorms. Which airport is more disrupted for arrivals?',
    'Miami. A ground stop halts arriving traffic completely until 16:00, while a Ground Delay Program at Boston only slows arrivals, with an average delay of 25 minutes.',
    'Boston. A delay programme is more serious than a ground stop.'),
  T('It is 11 January 2023. The FAA has paused all domestic departures across the United States because its NOTAM system, which sends safety notices to pilots, has failed. How disrupted is a domestic flight from Dallas to Chicago this morning?',
    'High. A nationwide departure pause means no domestic flight can take off until the FAA lifts it, so the Dallas to Chicago flight will be delayed. As the backlog clears, knock-on delays and cancellations are likely through the day.',
    'Low. The outage is only at one airport, so a flight from Dallas is not affected.'),
  T('My airline just tweeted about a company-wide IT outage; Detroit (DTW) itself shows no FAA delays. The airline has announced a company-wide IT outage and says it is holding its departures. Is a flight with that airline from DTW disrupted?',
    'Yes, probably. The FAA airport status shows conditions at the airport, not problems inside one airline. The airline\'s own announcement that it is holding departures is the stronger evidence. Expect delays and check the airline.',
    'No. The FAA shows no delays at DTW, so every flight is operating normally.'),
  T('Windy evening in Seattle. SEA arrival delays of 16 to 30 minutes, trend decreasing, because of wind. A passenger lands at SEA in 3 hours. How worried should they be?',
    'Only slightly. Arrivals are currently 16 to 30 minutes late, and the trend is decreasing, so by the time the flight lands in 3 hours the delay will probably be shorter or gone. It is not a cancellation risk.',
    'Very worried. Wind delays always get worse, so the flight will likely be diverted.'),
];

const main = import.meta.url === pathToFileURL(process.argv[1] || '').href;
const out = (file, rows) => main && writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
out('pairs/vulnerability_triage.jsonl', cvePairs);
out('pairs/task_execution_quality.jsonl', deliveryPairs);
out('pairs/travel_disruption_1130.jsonl', travelPairs);
out('pairs/task_quality_set2_1130.jsonl', deliveryPairsB);
if (main) console.log(`task_execution_quality_b: ${deliveryPairsB.length}, vulnerability_triage: ${cvePairs.length}, task_execution_quality: ${deliveryPairs.length}, travel_disruption: ${travelPairs.length}`);
