import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../api/look.js';

const ok = body => ({ ok: true, status: 200, json: async () => body });
function mock(routes) {
  const seen = [];
  globalThis.fetch = async url => {
    seen.push(url);
    for (const [part, resp] of routes) if (url.includes(part)) return typeof resp === 'function' ? resp() : resp;
    throw new Error('unexpected ' + url);
  };
  return seen;
}

test('registry: same GLEIF query as the truth-source file, readable fields', async () => {
  const seen = mock([['api.gleif.org', ok({ data: [{ id: 'W38RGI023J3WT1HWRP32', attributes: { lei: 'W38RGI023J3WT1HWRP32', entity: {
    legalName: { name: 'Siemens Aktiengesellschaft' }, registeredAs: 'HRB 6684', status: 'ACTIVE', jurisdiction: 'DE', creationDate: '1897-10-12T00:00:00Z',
    legalAddress: { addressLines: ['Werner-von-Siemens-Str. 1'], city: 'München', postalCode: '80333', country: 'DE' } } } }] })]]);
  const a = await answer({ kind: 'registry', name: 'Siemens Aktiengesellschaft', country: 'de' });
  assert.equal(a.found, true);
  assert.equal(a.legal_name, 'Siemens Aktiengesellschaft');
  assert.equal(a.registration_id, 'HRB 6684');
  assert.equal(a.incorporated, '1897-10-12');
  const u = new URL(seen[0]);
  assert.equal(u.searchParams.get('filter[entity.names]'), 'Siemens Aktiengesellschaft');
  assert.equal(u.searchParams.get('filter[entity.legalAddress.country]'), 'DE');
  assert.equal(u.searchParams.get('page[size]'), '1');
});

test('registry: a legal name in another script also shows its English name from GLEIF', async () => {
  mock([['api.gleif.org', ok({ data: [{ id: '5493006W3QUS5LMH6R84', attributes: { lei: '5493006W3QUS5LMH6R84', entity: {
    legalName: { name: 'トヨタ自動車株式会社', language: 'ja' }, otherNames: [{ name: 'Toyota Motor Corporation', language: 'en' }],
    registeredAs: '1803-01-018771', status: 'ACTIVE', jurisdiction: 'JP', creationDate: '1937-08-26T15:00:00Z',
    legalAddress: { addressLines: ['トヨタ町1番地'], city: '愛知県 豊田市', postalCode: '471-8571', country: 'JP' } } } }] })]]);
  const a = await answer({ kind: 'registry', name: 'Toyota Motor Corporation', country: 'JP' });
  assert.equal(a.legal_name, 'トヨタ自動車株式会社');
  assert.equal(a.english_name, 'Toyota Motor Corporation');
  assert.equal(a.registration_id, '1803-01-018771');
});

test('registry: a former name is never shown as the English name', async () => {
  mock([['api.gleif.org', ok({ data: [{ id: 'HWUPKR0MPOU8FGXBT394', attributes: { lei: 'HWUPKR0MPOU8FGXBT394', entity: {
    legalName: { name: 'Apple Inc.', language: 'en' }, otherNames: [{ name: 'Apple Computer, Inc.', language: 'en', type: 'PREVIOUS_LEGAL_NAME' }],
    registeredAs: '806592', status: 'ACTIVE', jurisdiction: 'US-CA', legalAddress: { addressLines: [], country: 'US' } } } }] })]]);
  const a = await answer({ kind: 'registry', name: 'Apple Inc.', country: 'US' });
  assert.equal(a.legal_name, 'Apple Inc.');
  assert.equal(a.english_name, null);
});

test('registry: no match is reported, not guessed; bad input refused', async () => {
  mock([['api.gleif.org', ok({ data: [] })]]);
  const a = await answer({ kind: 'registry', name: 'Nonexistent Widgets GmbH', country: 'DE' });
  assert.equal(a.found, false);
  await assert.rejects(answer({ kind: 'registry', name: 'X', country: 'Germany' }), e => e.status === 400);
});

test('fx: both sources side by side with their gap', async () => {
  mock([['frankfurter', ok({ date: '2026-12-01', rates: { USD: 1.05 } })], ['open.er-api', ok({ time_last_update_utc: 'Tue, 01 Dec 2026', rates: { USD: 1.0505 } })]]);
  const a = await answer({ kind: 'fx', from: 'eur', to: 'usd' });
  assert.equal(a.sources[0].rate, 1.05);
  assert.equal(a.sources[1].rate, 1.0505);
  assert.ok(a.gap_percent > 0.04 && a.gap_percent < 0.05);
});

test('fx: one source down still answers with the other; both down is an error', async () => {
  mock([['frankfurter', { ok: false, status: 503, json: async () => ({}) }], ['open.er-api', ok({ rates: { USD: 1.05 } })]]);
  const a = await answer({ kind: 'fx', from: 'EUR', to: 'USD' });
  assert.match(a.sources[0].error, /503/);
  assert.equal(a.gap_percent, null);
  mock([['frankfurter', { ok: false, status: 503, json: async () => ({}) }], ['open.er-api', { ok: false, status: 503, json: async () => ({}) }]]);
  await assert.rejects(answer({ kind: 'fx', from: 'EUR', to: 'USD' }), e => e.status === 502);
});

test('macro: IMF and World Bank side by side with the same codes as the truth-source files', async () => {
  const seen = mock([['imf.org', ok({ values: { LUR: { DEU: { 2023: 3.0 } } } })], ['worldbank.org', ok([{}, [{ value: 3.05 }]])]]);
  const a = await answer({ kind: 'macro', indicator: 'unemployment', country: 'deu', year: '2023' });
  assert.equal(a.sources[0].value, 3.0);
  assert.equal(a.sources[1].value, 3.05);
  assert.equal(a.gap_points, 0.05);
  assert.ok(seen.some(u => u.includes('/LUR/DEU?periods=2023')));
  assert.ok(seen.some(u => u.includes('/country/DEU/indicator/SL.UEM.TOTL.ZS?date=2023&format=json')));
});

test('macro: unsupported indicator, bad country or year refused', async () => {
  await assert.rejects(answer({ kind: 'macro', indicator: 'policy rate', country: 'DEU', year: '2023' }), e => e.status === 400);
  await assert.rejects(answer({ kind: 'macro', indicator: 'gdp', country: 'DE', year: '2023' }), e => e.status === 400);
  await assert.rejects(answer({ kind: 'macro', indicator: 'gdp', country: 'DEU', year: 'last year' }), e => e.status === 400);
  await assert.rejects(answer({ kind: 'nope' }), e => e.status === 400);
});
