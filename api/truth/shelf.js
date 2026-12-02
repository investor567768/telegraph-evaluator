// Truth source for Telegraph evaluators: the shelf price of a product at a store.
// Intent: LIVE_SHELF_PRICE_GENERAL (params product, store; answer price in major currency units,
// plus currency, product, store, date).
//
// Source: Open Prices by Open Food Facts (prices.openfoodfacts.org), an open database of shelf prices
// that people record, each with a photo of the shelf tag or the receipt as proof. No API key.
//
// Rule:
//   - The product must be a barcode (8 to 14 digits). A product name could match the wrong product,
//     so names get an error, never a guess.
//   - The store is matched against each price's store brand and name (case-insensitive). "Brand, City"
//     also requires the city, for example "Carrefour, Nancy".
//   - Only prices with a proof (photo or receipt), not marked as a duplicate, and at most 180 days old count.
//   - The most recent such price is returned, preferring a regular (not discounted) price on that date.
// Anything else returns an error rather than a guess.

const API = 'https://prices.openfoodfacts.org/api/v1/prices';
const MAX_AGE_DAYS = 180;
const UA = { 'user-agent': 'telegraph-evaluator/1.0 (+https://github.com/investor567768/telegraph-evaluator)', accept: 'application/json' };

class AnswerError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }

const TTL = 10 * 60 * 1000;
const cache = new Map();
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function parse(params) {
  const product = String(params.product || params.barcode || '').replace(/[\s-]/g, '');
  const storeRaw = String(params.store || params.retailer || '').trim();
  if (!product) throw new AnswerError(400, 'product is required: the product barcode, for example product=3017620422003.');
  if (!/^\d{8,14}$/.test(product)) throw new AnswerError(400, `product must be a barcode of 8 to 14 digits (asked: ${params.product}). Product names are not matched, so no answer is guessed.`);
  if (!storeRaw) throw new AnswerError(400, 'store is required, for example store=Carrefour or store=Carrefour, Nancy.');
  const [store, city] = storeRaw.split(',').map(s => norm(s));
  if (!store) throw new AnswerError(400, 'store is required, for example store=Carrefour.');
  return { product, store, city: city || null, storeRaw };
}

function matchesStore(item, q) {
  const loc = item.location || {};
  const names = [loc.osm_brand, loc.osm_name].map(norm).filter(Boolean);
  if (!names.some(n => n.includes(q.store))) return false;
  if (q.city && !norm(loc.osm_address_city).includes(q.city)) return false;
  return true;
}

async function answer(params, now = Date.now()) {
  const q = parse(params);
  const key = `${q.product}|${q.store}|${q.city || ''}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL) return hit.value;

  const url = `${API}?product_code=${q.product}&order_by=-date&size=100`;
  let r;
  try { r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) }); }
  catch { throw new AnswerError(502, 'Open Prices could not be reached. Try again shortly.'); }
  if (!r.ok) throw new AnswerError(502, `Open Prices answered HTTP ${r.status}.`);
  const j = await r.json();
  const items = Array.isArray(j.items) ? j.items : [];
  if (!items.length) throw new AnswerError(404, `Open Prices has no prices for barcode ${q.product}.`);

  const cutoff = now - MAX_AGE_DAYS * 864e5;
  const atStore = items.filter(i => matchesStore(i, q));
  if (!atStore.length) {
    const stores = [...new Set(items.map(i => (i.location && (i.location.osm_brand || i.location.osm_name)) || null).filter(Boolean))].slice(0, 10);
    throw new AnswerError(404, `No price for this product at "${q.storeRaw}" in Open Prices.`, { stores_with_prices: stores });
  }
  const usable = atStore.filter(i => i.proof_id && !i.duplicate_of && typeof i.price === 'number' && i.price > 0 && Date.parse(i.date) >= cutoff);
  if (!usable.length) {
    throw new AnswerError(404, `Prices exist at "${q.storeRaw}", but none has a proof and is less than ${MAX_AGE_DAYS} days old, so no answer is given.`,
      { latest_seen: atStore[0].date });
  }
  const latestDate = usable.map(i => i.date).sort().pop();
  const sameDay = usable.filter(i => i.date === latestDate);
  const pick = sameDay.find(i => !i.price_is_discounted) || sameDay[0];
  const loc = pick.location || {};

  const value = {
    product: q.product,
    product_name: pick.product_name || (pick.product && pick.product.product_name) || null,
    store: [loc.osm_name || loc.osm_brand, loc.osm_address_city, loc.osm_address_country].filter(Boolean).join(', '),
    price: pick.price,
    currency: pick.currency,
    date: pick.date,
    discounted: !!pick.price_is_discounted,
    price_per: pick.price_per || null,
    age_days: Math.floor((now - Date.parse(pick.date)) / 864e5),
    price_id: pick.id, proof_id: pick.proof_id,
    store_osm: loc.osm_type && loc.osm_id ? `${String(loc.osm_type).toLowerCase()}/${loc.osm_id}` : null,
    source: 'Open Prices (Open Food Facts), a shelf price recorded with a photo or receipt as proof',
    source_url: url,
    price_url: `https://prices.openfoodfacts.org/prices/${pick.id}`,
    method: `Most recent price at a matching store with a proof, not a duplicate, at most ${MAX_AGE_DAYS} days old; a regular price is preferred over a discounted one on the same date.`,
    checked_at: new Date(now).toISOString(),
  };
  cache.set(key, { at: now, value });
  return value;
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const out = await answer(Object.fromEntries(url.searchParams.entries()));
    res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=1200');
    res.statusCode = 200;
    res.end(JSON.stringify(out));
  } catch (e) {
    res.statusCode = e instanceof AnswerError ? e.status : 500;
    res.end(JSON.stringify({ error: e.message, ...(e.extra || {}), checked_at: new Date().toISOString() }));
  }
}

export { answer, parse, AnswerError, cache, MAX_AGE_DAYS };
