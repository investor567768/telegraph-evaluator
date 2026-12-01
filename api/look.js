// Live-checker helper for the site: shows exactly what three external truth sources return.
// It calls the same public addresses, with the same parameters, as the uploaded truth-source files:
//   registry -> GLEIF all-names search        (gleif-corporate-registry-allnames.yaml)
//   fx       -> Frankfurter (ECB) and open.er-api (frankfurter-fx.yaml, open-er-api-fx.yaml)
//   macro    -> IMF DataMapper and World Bank  (imf-macro-indicator.yaml, worldbank-macro-indicator.yaml)
// It is not a truth source itself and adds nothing: every answer includes the exact source URLs it read.

class AnswerError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const UA = { 'user-agent': 'telegraph-evaluator/1.0 (+https://github.com/investor567768/telegraph-evaluator)', accept: 'application/json' };
async function getJson(url) {
  let r;
  try { r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) }); }
  catch { return { ok: false, error: 'could not be reached' }; }
  if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
  try { return { ok: true, json: await r.json() }; } catch { return { ok: false, error: 'not JSON' }; }
}

const MACRO = {
  unemployment: { label: 'Unemployment rate', imf: 'LUR', wb: 'SL.UEM.TOTL.ZS' },
  inflation: { label: 'Inflation, consumer prices', imf: 'PCPIPCH', wb: 'FP.CPI.TOTL.ZG' },
  gdp: { label: 'Real GDP growth', imf: 'NGDP_RPCH', wb: 'NY.GDP.MKTP.KD.ZG' },
};

async function registry(q) {
  const name = String(q.name || '').trim();
  const country = String(q.country || '').trim().toUpperCase();
  if (!name || !/^[A-Z]{2}$/.test(country)) throw new AnswerError(400, 'name and a 2-letter country code are required, for example name=Siemens Aktiengesellschaft&country=DE.');
  const url = 'https://api.gleif.org/api/v1/lei-records?' + new URLSearchParams({ 'filter[entity.names]': name, 'filter[entity.legalAddress.country]': country, 'page[size]': '1' });
  const g = await getJson(url);
  if (!g.ok) throw new AnswerError(502, `GLEIF ${g.error}.`);
  const rec = g.json && g.json.data && g.json.data[0];
  if (!rec) return { kind: 'registry', found: false, query: { name, country }, source_url: url };
  const e = rec.attributes.entity;
  const a = e.legalAddress || {};
  const legal = e.legalName && e.legalName.name;
  // Only when the legal name is in a non-Latin script (e.g. Japanese): show its English legal name. Former names are never used.
  const nonLatin = /[^\u0000-\u024F\u1E00-\u1EFF\s.,&'()\-]/.test(legal || '');
  const en = nonLatin ? (e.otherNames || []).find(n => /^en/i.test(n.language || '') && n.name && n.name !== legal && !/PREVIOUS/i.test(n.type || '')) : null;
  return { kind: 'registry', found: true, query: { name, country },
    legal_name: legal, english_name: en ? en.name : null, lei: rec.attributes.lei || rec.id,
    registration_id: e.registeredAs || null, status: e.status, jurisdiction: e.jurisdiction,
    registered_address: [...(a.addressLines || []), a.city, a.postalCode, a.country].filter(Boolean).join(', '),
    incorporated: e.creationDate ? String(e.creationDate).slice(0, 10) : null, source_url: url };
}

async function fx(q) {
  const from = String(q.from || '').trim().toUpperCase();
  const to = String(q.to || 'USD').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new AnswerError(400, 'from and to must be 3-letter currency codes, for example from=EUR&to=USD.');
  const u1 = `https://api.frankfurter.dev/v1/latest?from=${from}&to=${to}`;
  const u2 = `https://open.er-api.com/v6/latest/${from}`;
  const [a, b] = await Promise.all([getJson(u1), getJson(u2)]);
  const s1 = a.ok && a.json.rates && typeof a.json.rates[to] === 'number' ? { rate: a.json.rates[to], date: a.json.date } : { error: a.ok ? `no ${to} rate` : a.error };
  const s2 = b.ok && b.json.rates && typeof b.json.rates[to] === 'number' ? { rate: b.json.rates[to], date: b.json.time_last_update_utc || null } : { error: b.ok ? `no ${to} rate` : b.error };
  if (s1.error && s2.error) throw new AnswerError(502, `Neither source answered (Frankfurter: ${s1.error}; open.er-api: ${s2.error}).`);
  const gap = !s1.error && !s2.error ? Math.abs(s1.rate - s2.rate) / ((s1.rate + s2.rate) / 2) * 100 : null;
  return { kind: 'fx', from, to,
    sources: [{ name: 'Frankfurter (European Central Bank)', url: u1, ...s1 }, { name: 'open.er-api', url: u2, ...s2 }],
    gap_percent: gap === null ? null : Math.round(gap * 1000) / 1000 };
}

async function macro(q) {
  const ind = MACRO[String(q.indicator || '').trim().toLowerCase()];
  const country = String(q.country || '').trim().toUpperCase();
  const year = String(q.year || '').trim();
  if (!ind) throw new AnswerError(400, 'indicator must be unemployment, inflation or gdp.');
  if (!/^[A-Z]{3}$/.test(country)) throw new AnswerError(400, 'country must be a 3-letter code, for example DEU or USA.');
  if (!/^(19|20)\d\d$/.test(year)) throw new AnswerError(400, 'year must be a four-digit year, for example 2023.');
  const u1 = `https://www.imf.org/external/datamapper/api/v1/${ind.imf}/${country}?periods=${year}`;
  const u2 = `https://api.worldbank.org/v2/country/${country}/indicator/${ind.wb}?date=${year}&format=json`;
  const [a, b] = await Promise.all([getJson(u1), getJson(u2)]);
  let v1 = null, v2 = null;
  try { v1 = a.json.values[ind.imf][country][year]; } catch { /* missing */ }
  try { v2 = b.json[1][0].value; } catch { /* missing */ }
  const s1 = typeof v1 === 'number' ? { value: v1 } : { error: a.ok ? 'no value for this year' : a.error };
  const s2 = typeof v2 === 'number' ? { value: v2 } : { error: b.ok ? 'no value for this year' : b.error };
  if (s1.error && s2.error) throw new AnswerError(404, `Neither source has a value (IMF: ${s1.error}; World Bank: ${s2.error}).`);
  return { kind: 'macro', indicator: ind.label, country, year, unit: 'percent',
    sources: [{ name: 'IMF DataMapper', url: u1, ...s1 }, { name: 'World Bank', url: u2, ...s2 }],
    gap_points: !s1.error && !s2.error ? Math.round(Math.abs(s1.value - s2.value) * 100) / 100 : null };
}

async function answer(q) {
  const kind = String(q.kind || '');
  if (kind === 'registry') return registry(q);
  if (kind === 'fx') return fx(q);
  if (kind === 'macro') return macro(q);
  throw new AnswerError(400, 'kind must be registry, fx or macro.');
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const out = await answer(Object.fromEntries(url.searchParams.entries()));
    res.setHeader('cache-control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.statusCode = 200;
    res.end(JSON.stringify({ ...out, checked_at: new Date().toISOString() }));
  } catch (e) {
    res.statusCode = e instanceof AnswerError ? e.status : 500;
    res.end(JSON.stringify({ error: e.message, checked_at: new Date().toISOString() }));
  }
}

export { answer, AnswerError, MACRO };
