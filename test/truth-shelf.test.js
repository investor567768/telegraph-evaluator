import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, parse, cache } from '../api/truth/shelf.js';

const NOW = Date.parse('2026-12-02T08:00:00Z');
const loc = (name, brand, city, id) => ({ osm_name: name, osm_brand: brand, osm_address_city: city, osm_address_country: 'France', osm_type: 'NODE', osm_id: id });
// Shapes copied from the real Open Prices answer for barcode 3017620422003 (checked 2 Dec 2026).
const ITEMS = [
  { id: 360319, price: 4.05, currency: 'EUR', date: '2026-11-05', proof_id: 144114, duplicate_of: null, price_is_discounted: false, price_per: null, product_name: '400G NUTELLA', location: loc('Carrefour City', 'Carrefour City', 'Nancy', 2111106074) },
  { id: 341942, price: 4.45, currency: 'EUR', date: '2026-10-06', proof_id: 138142, duplicate_of: null, price_is_discounted: false, price_per: null, product_name: '400G NUTELLA', location: loc('Carrefour Express Nancy Leopold', 'Carrefour Express', 'Nancy', 3423864836) },
  { id: 330442, price: 4.68, currency: 'EUR', date: '2026-09-13', proof_id: 133585, duplicate_of: null, price_is_discounted: false, price_per: null, product_name: '400G NUTELLA', location: loc('Carrefour Express', 'Carrefour Express', 'La Tronche', 9221544817) },
  { id: 200001, price: 3.99, currency: 'EUR', date: '2026-11-20', proof_id: null, duplicate_of: null, price_is_discounted: false, location: loc('Lidl', 'Lidl', 'Lyon', 1) },
  { id: 100001, price: 3.49, currency: 'EUR', date: '2025-01-10', proof_id: 5, duplicate_of: null, price_is_discounted: false, location: loc('Auchan', 'Auchan', 'Paris', 2) },
];
function mock(items = ITEMS, status = 200) {
  const seen = [];
  globalThis.fetch = async url => { seen.push(url); return { ok: status < 400, status, json: async () => ({ items, total: items.length }) }; };
  return seen;
}

test('parses barcode and store; refuses product names', () => {
  assert.deepEqual(parse({ product: '3017620422003', store: 'Carrefour, Nancy' }), { product: '3017620422003', store: 'carrefour', city: 'nancy', storeRaw: 'Carrefour, Nancy' });
  assert.throws(() => parse({ product: 'Nutella 400g', store: 'Carrefour' }), e => e.status === 400 && /barcode/.test(e.message));
  assert.throws(() => parse({ product: '3017620422003' }), e => e.status === 400);
});

test('latest proven price at the store, with date, proof and source', async () => {
  cache.clear();
  const seen = mock();
  const a = await answer({ product: '3017620422003', store: 'Carrefour' }, NOW);
  assert.equal(a.price, 4.05);
  assert.equal(a.currency, 'EUR');
  assert.equal(a.date, '2026-11-05');
  assert.equal(a.store, 'Carrefour City, Nancy, France');
  assert.equal(a.proof_id, 144114);
  assert.equal(a.age_days, 27);
  assert.match(seen[0], /product_code=3017620422003&order_by=-date/);
});

test('city narrows the store', async () => {
  cache.clear(); mock();
  const a = await answer({ product: '3017620422003', store: 'Carrefour Express, La Tronche' }, NOW);
  assert.equal(a.price, 4.68);
});

test('a price without proof is never used', async () => {
  cache.clear(); mock();
  await assert.rejects(answer({ product: '3017620422003', store: 'Lidl' }, NOW), e => e.status === 404 && /proof/.test(e.message));
});

test('an old price is refused', async () => {
  cache.clear(); mock();
  await assert.rejects(answer({ product: '3017620422003', store: 'Auchan' }, NOW), e => e.status === 404 && /180 days/.test(e.message));
});

test('unknown store lists stores that do have prices', async () => {
  cache.clear(); mock();
  await assert.rejects(answer({ product: '3017620422003', store: 'Tesco' }, NOW), e => e.status === 404 && e.extra.stores_with_prices.includes('Carrefour City'));
});

test('regular price preferred over a discounted one on the same day; duplicates skipped', async () => {
  cache.clear();
  mock([
    { id: 2, price: 2.99, currency: 'EUR', date: '2026-11-30', proof_id: 9, duplicate_of: null, price_is_discounted: true, location: loc('Monoprix', 'Monoprix', 'Paris', 3) },
    { id: 3, price: 3.79, currency: 'EUR', date: '2026-11-30', proof_id: 9, duplicate_of: null, price_is_discounted: false, location: loc('Monoprix', 'Monoprix', 'Paris', 3) },
    { id: 4, price: 1.00, currency: 'EUR', date: '2026-12-01', proof_id: 9, duplicate_of: 3, price_is_discounted: false, location: loc('Monoprix', 'Monoprix', 'Paris', 3) },
  ]);
  const a = await answer({ product: '3017620422003', store: 'monoprix' }, NOW);
  assert.equal(a.price, 3.79);
  assert.equal(a.discounted, false);
});

test('no prices or source down is an error', async () => {
  cache.clear(); mock([]);
  await assert.rejects(answer({ product: '12345678', store: 'Carrefour' }, NOW), e => e.status === 404);
  cache.clear(); mock(ITEMS, 503);
  await assert.rejects(answer({ product: '3017620422003', store: 'Carrefour' }, NOW), e => e.status === 502);
});
