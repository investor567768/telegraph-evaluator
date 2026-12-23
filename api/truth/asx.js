// Truth source for Telegraph evaluators: STOCK_PRICE_ASX_EQUITY (answer: price_aud).
// For one ASX code it returns the last traded price in Australian dollars exactly as the exchange's
// own company quote reports it (priceLast from the quote service behind asx.com.au). One source and
// one rule, no fallback, so the reference always means the same thing. Prices are delayed about
// 20 minutes; outside trading hours it is the previous session's close.
//   200 {ticker, price_aud, company, source, source_url, fetched_at}
//   400 malformed code, 404 code not listed or no last price, 503 exchange quote service unreachable
// Uses ASX quote data; not endorsed by ASX. Operated by Chrysolite (investor567768); no model output.

const API = code => `https://asx.api.markitdigital.com/asx-research/1.0/companies/${encodeURIComponent(code)}/header`;
const PAGE = code => `https://www.asx.com.au/markets/trade-our-cash-market/overview/equities/${code.toLowerCase()}`;
const UA = { 'user-agent': 'telegraph-provider-truth/1.0 (+https://github.com/investor567768/telegraph-evaluator)' };

export function parseCode(raw) {
  const m = String(raw || '').trim().toUpperCase().match(/^(?:ASX:)?([A-Z0-9]{2,6})(?:\.AX)?$/);
  return m ? m[1] : null;
}

export async function lookup(code) {
  let r;
  try { r = await fetch(API(code), { headers: UA, signal: AbortSignal.timeout(8000) }); }
  catch (e) { return [503, { error: 'ASX quote service unreachable' }]; }
  if (r.status === 400 || r.status === 404) return [404, { error: `${code} is not a listed ASX code` }];
  if (!r.ok) return [503, { error: `ASX quote service answered HTTP ${r.status}` }];
  let data;
  try { data = ((await r.json()) || {}).data || {}; } catch (e) { return [503, { error: 'ASX quote service returned something that is not JSON' }]; }
  const price = data.priceLast;
  if (typeof price !== 'number' || !(price > 0)) return [404, { error: `${code} has no last price` }];
  return [200, { ticker: code, price_aud: Math.round(price * 10000) / 10000, company: data.displayName || null,
    source: 'ASX company quote (priceLast)', source_url: PAGE(code), fetched_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }];
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const code = parseCode(url.searchParams.get('ticker') || url.searchParams.get('symbol'));
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  if (!code) { res.statusCode = 400; res.setHeader('cache-control', 'no-store'); return res.end(JSON.stringify({ error: 'give ?ticker=<ASX code>, for example BHP' })); }
  const [status, body] = await lookup(code);
  res.statusCode = status;
  res.setHeader('cache-control', status === 200 ? 'public, s-maxage=60' : 'no-store');
  res.end(JSON.stringify(body));
}
