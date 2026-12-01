import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, normalise, apyBps, decodeString, decodeAddressArray, cache, CHAINS } from '../api/truth/yield.js';

// ---- helpers that build real ABI-encoded answers ----
const w = n => BigInt(n).toString(16).padStart(64, '0');
const encAddrs = addrs => '0x' + w(32) + w(addrs.length) + addrs.map(a => a.slice(2).toLowerCase().padStart(64, '0')).join('');
const encString = s => { const h = Buffer.from(s, 'utf8').toString('hex'); return '0x' + w(32) + w(s.length) + h.padEnd(Math.ceil(h.length / 64) * 64 || 64, '0'); };
const encReserve = rateRay => '0x' + w(0) + w(10n ** 27n) + w(rateRay) + Array(12).fill(w(0)).join('');

const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const MKR = '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2';
const RATE = 5n * 10n ** 25n; // 5% a year as a ray

// Mock JSON-RPC: per-node behaviour, per-asset rates.
function mockNodes({ chainId = 1, head = 21000000, rates = {}, down = [], wrongChain = [], noBatch = false } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, body });
    if (down.includes(url)) throw new Error('down');
    const one = req => {
      const { method, params, id } = req;
      if (method === 'eth_chainId') return { id, result: '0x' + (wrongChain.includes(url) ? 999 : chainId).toString(16) };
      if (method === 'eth_blockNumber') return { id, result: '0x' + head.toString(16) };
      if (method === 'eth_call') {
        const { to, data } = params[0];
        if (data === '0xd1946dbc') return { id, result: encAddrs([USDC, WETH, MKR]) };
        if (data === '0x95d89b41') {
          if (to === USDC) return { id, result: encString('USDC') };
          if (to === WETH) return { id, result: encString('WETH') };
          if (to === MKR) return { id, result: '0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0') }; // bytes32 symbol
        }
        if (data.startsWith('0x35ea6a75')) {
          const asset = '0x' + data.slice(-40);
          const r = (rates[url] && rates[url][asset]) ?? rates[asset] ?? RATE;
          return { id, result: encReserve(r) };
        }
      }
      return { id, error: { message: 'unknown' } };
    };
    if (Array.isArray(body)) {
      if (noBatch) return { ok: true, status: 200, json: async () => ({ error: { message: 'batch not allowed' } }) };
      return { ok: true, status: 200, json: async () => body.map(one) };
    }
    return { ok: true, status: 200, json: async () => one(body) };
  };
  return calls;
}

test('normalises project, symbol and chain; refuses other projects and chains', () => {
  assert.deepEqual(normalise({ project: 'aave-v3', symbol: 'USDC', chain: 'Ethereum' }), { project: 'aave-v3', symbol: 'USDC', chain: 'ethereum' });
  assert.equal(normalise({ project: 'Aave V3', symbol: 'x', chain: 'Arbitrum One' }).chain, 'arbitrum');
  assert.equal(normalise({ project: 'aave', symbol: 'x', chain: 'OP Mainnet' }).chain, 'optimism');
  assert.throws(() => normalise({ project: 'compound-v3', symbol: 'USDC', chain: 'Ethereum' }), /Only Aave v3/);
  assert.throws(() => normalise({ project: 'aave-v2', symbol: 'USDC', chain: 'Ethereum' }), /Only Aave v3/);
  assert.throws(() => normalise({ project: 'aave-v3', symbol: 'USDC', chain: 'Solana' }), /not supported/);
  assert.throws(() => normalise({ project: 'aave-v3', chain: 'Ethereum' }), /required/);
});

test('APY maths: 5% a year compounding per second is about 5.127%', () => {
  const { apy_bps, apr_bps } = apyBps(RATE);
  assert.equal(apr_bps, 500);
  assert.ok(Math.abs(apy_bps - 10000 * (Math.exp(0.05) - 1)) < 0.01, String(apy_bps));
  assert.equal(apyBps(0n).apy_bps, 0);
});

test('decodes ABI strings, bytes32 symbols and address arrays', () => {
  assert.equal(decodeString(encString('USDC')), 'USDC');
  assert.equal(decodeString('0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0')), 'MKR');
  assert.deepEqual(decodeAddressArray(encAddrs([USDC, WETH])), [USDC, WETH]);
});

test('answers USDC on Ethereum when two nodes agree at a pinned block', async () => {
  cache.clear();
  const calls = mockNodes();
  const a = await answer({ project: 'aave-v3', symbol: 'usdc', chain: 'Ethereum' });
  assert.equal(a.symbol, 'USDC');
  assert.equal(a.asset, USDC);
  assert.equal(a.block, 21000000 - 2);
  assert.equal(a.supply_apr, 500);
  assert.ok(Math.abs(a.supply_apy - 512.71) < 0.01, String(a.supply_apy));
  assert.equal(a.nodes_agreed.length, 2);
  assert.notEqual(a.nodes_agreed[0], a.nodes_agreed[1]);
  // every eth_call is pinned to the same block
  const tags = calls.flatMap(c => (Array.isArray(c.body) ? c.body : [c.body])).filter(b => b.method === 'eth_call').map(b => b.params[1]);
  assert.ok(tags.length > 0 && tags.every(t => t === '0x' + (21000000 - 2).toString(16)));
});

test('no answer when the two nodes disagree', async () => {
  cache.clear();
  const [n1, n2] = CHAINS.ethereum.rpc;
  mockNodes({ rates: { [n2]: { [USDC]: RATE + 1n } } });
  await assert.rejects(answer({ project: 'aave-v3', symbol: 'USDC', chain: 'Ethereum' }), e => e.status === 502 && /different rates/.test(e.message));
});

test('skips a node that is down or on the wrong chain, and uses the next one', async () => {
  cache.clear();
  const [n1, n2, n3] = CHAINS.ethereum.rpc;
  mockNodes({ down: [n1] });
  const a = await answer({ project: 'aave-v3', symbol: 'WETH', chain: 'ethereum' });
  assert.deepEqual(a.nodes_agreed, [n2, n3]);
  cache.clear();
  mockNodes({ wrongChain: [n2] });
  const b = await answer({ project: 'aave-v3', symbol: 'WETH', chain: 'ethereum' });
  assert.deepEqual(b.nodes_agreed, [n1, n3]);
});

test('no answer when fewer than two nodes answer', async () => {
  cache.clear();
  mockNodes({ down: CHAINS.ethereum.rpc.slice(0, 2) });
  await assert.rejects(answer({ project: 'aave-v3', symbol: 'USDC', chain: 'ethereum' }), e => e.status === 502 && /Fewer than two/.test(e.message));
});

test('unknown symbol is an error that lists the real reserves; bytes32 symbols work', async () => {
  cache.clear();
  mockNodes();
  await assert.rejects(answer({ project: 'aave-v3', symbol: 'DOGE', chain: 'ethereum' }),
    e => e.status === 404 && e.extra.reserves.includes('USDC') && e.extra.reserves.includes('MKR'));
  const m = await answer({ project: 'aave-v3', symbol: 'MKR', chain: 'ethereum' });
  assert.equal(m.asset, MKR);
});

test('works when a node refuses batch requests', async () => {
  cache.clear();
  mockNodes({ noBatch: true });
  const a = await answer({ project: 'aave-v3', symbol: 'USDC', chain: 'ethereum' });
  assert.equal(a.symbol, 'USDC');
});

test('uses the right chain id and pool for each chain', async () => {
  cache.clear();
  mockNodes({ chainId: 8453 });
  const a = await answer({ project: 'aave-v3', symbol: 'USDC', chain: 'Base' });
  assert.equal(a.chain_id, 8453);
  assert.equal(a.pool, CHAINS.base.pool);
});
