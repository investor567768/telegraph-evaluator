import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, normalise, microUnits, wholeString, decodeRound, cache, FEEDS, RPC } from '../api/truth/reserve.js';

const w = n => (BigInt(n) < 0n ? (1n << 256n) + BigInt(n) : BigInt(n)).toString(16).padStart(64, '0');
const encString = s => { const h = Buffer.from(s, 'utf8').toString('hex'); return '0x' + w(32) + w(s.length) + h.padEnd(Math.ceil(h.length / 64) * 64 || 64, '0'); };
const encRound = (roundId, ans, updatedAt) => '0x' + w(roundId) + w(ans) + w(updatedAt) + w(updatedAt) + w(roundId);

const HEAD = 21000000;
const NOW = 1796140000; // block timestamp used by the mock

// TUSD: 18 decimals. 494,123,456.789 USD
const TUSD_ANS = 494123456789000000000000000n;

function mockNodes({ feeds = {}, down = [], diff = {}, descs = {}, decs = {}, blockTime = NOW } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, body });
    if (down.includes(url)) throw new Error('down');
    const { method, params, id } = body;
    let result;
    if (method === 'eth_chainId') result = '0x1';
    else if (method === 'eth_blockNumber') result = '0x' + HEAD.toString(16);
    else if (method === 'eth_getBlockByNumber') result = { number: params[0], timestamp: '0x' + blockTime.toString(16) };
    else if (method === 'eth_call') {
      const { to, data } = params[0];
      const key = Object.keys(FEEDS).find(k => FEEDS[k].feed.toLowerCase() === to.toLowerCase());
      const f = feeds[key] || {};
      if (data === '0x313ce567') result = '0x' + w(decs[key] ?? FEEDS[key].decimals);
      else if (data === '0x7284e416') result = encString(descs[key] ?? `${key} Reserves`);
      else if (data === '0xfeaf968c') {
        const d = (diff[url] || {});
        result = encRound(d.roundId ?? f.roundId ?? 100, d.answer ?? f.answer ?? 1n, f.updatedAt ?? NOW - 3600);
      }
    }
    return { ok: true, status: 200, json: async () => (result === undefined ? { id, error: { message: 'x' } } : { id, result }) };
  };
  return calls;
}

test('normalises symbols and addresses; refuses uncovered assets', () => {
  assert.equal(normalise({ asset: 'tusd' }), 'TUSD');
  assert.equal(normalise({ asset: '0x0000000000085d4780B73119b644AE5ecd22b376' }), 'TUSD');
  assert.equal(normalise({ asset: FEEDS.FBTC.feed.toLowerCase() }), 'FBTC');
  assert.throws(() => normalise({ asset: 'USDT' }), e => e.status === 404 && /No Proof of Reserve feed/.test(e.message));
  assert.throws(() => normalise({}), e => e.status === 400);
});

test('micro-units and whole-unit strings for 18, 8 and 6 decimals', () => {
  assert.equal(microUnits(TUSD_ANS, 18), 494123456789000n);
  assert.equal(wholeString(TUSD_ANS, 18), '494123456.789');
  assert.equal(microUnits(512345678901n, 8), 5123456789n); // 5123.45678901 BTC -> micro, rounded down
  assert.equal(wholeString(512345678901n, 8), '5123.45678901');
  assert.equal(microUnits(25000000000000n, 6), 25000000000000n);
});

test('decodes latestRoundData', () => {
  const r = decodeRound(encRound(7, 123, 456));
  assert.equal(r.roundId, 7n); assert.equal(r.answer, 123n); assert.equal(r.updatedAt, 456);
});

test('TUSD: answer when two nodes agree at a pinned block', async () => {
  cache.clear();
  const calls = mockNodes({ feeds: { TUSD: { answer: TUSD_ANS } } });
  const a = await answer({ asset: 'TUSD' });
  assert.equal(a.attested_reserve, 494123456789000);
  assert.equal(a.attested_reserve_whole, '494123456.789');
  assert.equal(a.block, String(HEAD - 2));
  assert.equal(a.reserve_asset, 'USD');
  assert.match(a.source, /Chainlink Proof of Reserve feed "TUSD Reserves".*MooreHK/);
  assert.deepEqual(a.nodes_agreed, RPC.slice(0, 2));
  const tags = calls.filter(c => c.body.method === 'eth_call').map(c => c.body.params[1]);
  assert.ok(tags.length > 0 && tags.every(t => t === '0x' + (HEAD - 2).toString(16)));
});

test('FBTC: 8-decimal feed in micro-BTC', async () => {
  cache.clear();
  mockNodes({ feeds: { FBTC: { answer: 512345678901n } }, descs: { FBTC: 'FBTC PoR' } });
  const a = await answer({ asset: 'fbtc' });
  assert.equal(a.attested_reserve, 5123456789);
  assert.equal(a.reserve_asset, 'BTC');
});

test('no answer when the two nodes disagree', async () => {
  cache.clear();
  mockNodes({ feeds: { TUSD: { answer: TUSD_ANS } }, diff: { [RPC[1]]: { answer: TUSD_ANS + 1n } } });
  await assert.rejects(answer({ asset: 'TUSD' }), e => e.status === 502 && /different rounds/.test(e.message));
});

test('no answer when the feed is not the expected one (decimals or description)', async () => {
  cache.clear();
  mockNodes({ decs: { TUSD: 8 } });
  await assert.rejects(answer({ asset: 'TUSD' }), e => /decimals/.test(e.message));
  cache.clear();
  mockNodes({ descs: { USDW: 'ETH / USD' } });
  await assert.rejects(answer({ asset: 'USDW' }), e => /does not match/.test(e.message));
});

test('stale attestation is refused', async () => {
  cache.clear();
  mockNodes({ feeds: { USDW: { answer: 1000000n, updatedAt: NOW - (43200 + 3600 + 60) } } });
  await assert.rejects(answer({ asset: 'USDW' }), e => e.status === 502 && /stale/.test(e.message));
});

test('zero or negative reserve is refused', async () => {
  cache.clear();
  mockNodes({ feeds: { TUSD: { answer: 0n } } });
  await assert.rejects(answer({ asset: 'TUSD' }), e => /not a usable attestation/.test(e.message));
});

test('a node that is down is skipped; fewer than two nodes is an error', async () => {
  cache.clear();
  mockNodes({ feeds: { TUSD: { answer: TUSD_ANS } }, down: [RPC[0]] });
  const a = await answer({ asset: 'TUSD' });
  assert.deepEqual(a.nodes_agreed, [RPC[1], RPC[2]]);
  cache.clear();
  mockNodes({ down: RPC.slice(0, 2) });
  await assert.rejects(answer({ asset: 'TUSD' }), e => /Fewer than two/.test(e.message));
});
