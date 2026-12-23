import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCode, lookup } from '../api/truth/asx.js';

// Shape copied from the ASX quote service's live answer for WOW on 23 Dec 2026.
const WOW = { data: { dateListed: '1993-07-12', displayName: 'WOOLWORTHS GROUP LIMITED', priceAsk: 36.7, priceBid: 36.46, priceLast: 36.49, symbol: 'WOW', statusCode: '' } };

test('ASX codes are read the way people write them', () => {
  assert.equal(parseCode('wow'), 'WOW');
  assert.equal(parseCode('ASX:BHP'), 'BHP');
  assert.equal(parseCode('CBA.AX'), 'CBA');
  assert.equal(parseCode('bad code!'), null);
});
test('returns the exchange last price, and refuses what it cannot answer', async () => {
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => WOW });
  const [s, b] = await lookup('WOW');
  assert.equal(s, 200); assert.equal(b.price_aud, 36.49); assert.equal(b.company, 'WOOLWORTHS GROUP LIMITED');
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  assert.equal((await lookup('XYZQ'))[0], 404);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: { priceLast: null } }) });
  assert.equal((await lookup('ABC'))[0], 404);
  globalThis.fetch = async () => { throw new Error('down'); };
  assert.equal((await lookup('WOW'))[0], 503);
});
