// Truth source for Telegraph evaluators: lending supply APY, read from the protocol's own contract.
// Intent: CRYPTO_YIELD_RATE_GENERAL (params project, symbol, chain; answer supply_apy in basis points).
//
// Rule: the answer comes from the Aave v3 Pool contract itself, not from an aggregator.
//   1. Node A gives the latest block; we use the block 2 below it, so every read is pinned to one block.
//   2. Node A lists the pool's reserves and their symbols; the asked symbol must match exactly.
//   3. Node A and node B (two different public RPC providers) each return the reserve's
//      currentLiquidityRate at that same block. If they differ, there is no answer.
//   4. supply_apy = (1 + rate / seconds_per_year) ^ seconds_per_year - 1, the same compounding Aave uses,
//      in basis points (1% = 100 bps).
//
// Scope, stated plainly: Aave v3 only, on Ethereum, Arbitrum, Base, Optimism, Polygon and Avalanche.
// Any other project gets an error, never a guess. No API key is used anywhere.

const RAY = 1e27;
const SECONDS_PER_YEAR = 31536000;
const SEL = { reservesList: '0xd1946dbc', reserveData: '0x35ea6a75', symbol: '0x95d89b41' };

const CHAINS = {
  ethereum: { id: 1, pool: '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2',
    rpc: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'] },
  arbitrum: { id: 42161, pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    rpc: ['https://arbitrum-one-rpc.publicnode.com', 'https://arbitrum.drpc.org', 'https://1rpc.io/arb'] },
  base: { id: 8453, pool: '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5',
    rpc: ['https://base-rpc.publicnode.com', 'https://base.drpc.org', 'https://1rpc.io/base'] },
  optimism: { id: 10, pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    rpc: ['https://optimism-rpc.publicnode.com', 'https://optimism.drpc.org', 'https://1rpc.io/op'] },
  polygon: { id: 137, pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    rpc: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://1rpc.io/matic'] },
  avalanche: { id: 43114, pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    rpc: ['https://avalanche-c-chain-rpc.publicnode.com', 'https://avalanche.drpc.org', 'https://1rpc.io/avax/c'] },
};
const CHAIN_ALIASES = {
  ethereum: 'ethereum', eth: 'ethereum', mainnet: 'ethereum', 'ethereum mainnet': 'ethereum',
  arbitrum: 'arbitrum', 'arbitrum one': 'arbitrum', arb: 'arbitrum',
  base: 'base',
  optimism: 'optimism', 'op mainnet': 'optimism', op: 'optimism',
  polygon: 'polygon', 'polygon pos': 'polygon', matic: 'polygon',
  avalanche: 'avalanche', avax: 'avalanche', 'avalanche c-chain': 'avalanche',
};

class AnswerError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }

const TTL = 60 * 1000;
const cache = new Map();

function normalise(params) {
  const project = String(params.project || '').trim().toLowerCase();
  const symbol = String(params.symbol || params.asset || '').trim();
  const chainRaw = String(params.chain || '').trim().toLowerCase();
  if (!project || !symbol || !chainRaw) throw new AnswerError(400, 'project, symbol and chain are required, for example project=aave-v3&symbol=USDC&chain=Ethereum.');
  if (!/^aave[\s_-]*(v3|v-3|3)?$/.test(project)) throw new AnswerError(400, `Only Aave v3 is supported (asked: ${params.project}). No answer is given for other projects.`);
  const chain = CHAIN_ALIASES[chainRaw];
  if (!chain) throw new AnswerError(400, `Chain not supported: ${params.chain}. Supported: ${Object.keys(CHAINS).join(', ')}.`);
  return { project: 'aave-v3', symbol, chain };
}

async function rpc(url, body) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  } catch (e) { throw new Error(`${url} unreachable`); }
  if (!r.ok) throw new Error(`${url} HTTP ${r.status}`);
  return r.json();
}
async function call1(url, method, params) {
  const j = await rpc(url, { jsonrpc: '2.0', id: 1, method, params });
  if (!j || j.error || j.result === undefined) throw new Error(`${url} ${method} failed${j && j.error ? ': ' + j.error.message : ''}`);
  return j.result;
}

// Find nodes that answer for the right chain. Returns [{url, head}] in list order.
async function liveNodes(chain) {
  const c = CHAINS[chain];
  const out = [];
  for (const url of c.rpc) {
    try {
      const id = parseInt(await call1(url, 'eth_chainId', []), 16);
      if (id !== c.id) continue;
      const head = parseInt(await call1(url, 'eth_blockNumber', []), 16);
      out.push({ url, head });
    } catch { /* node down or wrong: skip it */ }
    if (out.length === 2) break;
  }
  return out;
}

const word = (hex, i) => hex.slice(2 + 64 * i, 2 + 64 * (i + 1));
function decodeAddressArray(hex) {
  const n = parseInt(word(hex, 1), 16);
  const out = [];
  for (let i = 0; i < n; i++) out.push('0x' + word(hex, 2 + i).slice(24));
  return out;
}
function decodeString(hex) {
  if (!hex || hex === '0x') return '';
  if (hex.length === 66) return Buffer.from(hex.slice(2), 'hex').toString('utf8').replace(/\0+$/, ''); // bytes32 symbols
  const len = parseInt(word(hex, 1), 16);
  return Buffer.from(hex.slice(2 + 128, 2 + 128 + len * 2), 'hex').toString('utf8');
}

async function symbolsOf(url, assets, blockTag) {
  const batch = assets.map((a, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_call', params: [{ to: a, data: SEL.symbol }, blockTag] }));
  let res;
  try { res = await rpc(url, batch); } catch { res = null; }
  if (Array.isArray(res) && res.length === assets.length) {
    const byId = new Map(res.map(x => [x.id, x.result]));
    return assets.map((a, i) => decodeString(byId.get(i)));
  }
  return Promise.all(assets.map(a => call1(url, 'eth_call', [{ to: a, data: SEL.symbol }, blockTag]).then(decodeString).catch(() => '')));
}

function apyBps(rateRay) {
  const r = Number(rateRay) / RAY; // yearly rate as a fraction
  const apy = Math.expm1(SECONDS_PER_YEAR * Math.log1p(r / SECONDS_PER_YEAR));
  return { apy_bps: Math.round(apy * 1e4 * 1e6) / 1e6, apr_bps: Math.round(r * 1e4 * 1e6) / 1e6 };
}

async function answer(params) {
  const q = normalise(params);
  const key = `${q.chain}|${q.symbol.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const c = CHAINS[q.chain];
  const nodes = await liveNodes(q.chain);
  if (nodes.length < 2) throw new AnswerError(502, `Fewer than two public ${q.chain} nodes answered, so no answer is given. Try again shortly.`);
  const block = Math.min(nodes[0].head, nodes[1].head) - 2;
  const blockTag = '0x' + block.toString(16);

  const list = decodeAddressArray(await call1(nodes[0].url, 'eth_call', [{ to: c.pool, data: SEL.reservesList }, blockTag]));
  if (!list.length) throw new AnswerError(502, 'The Aave v3 pool returned no reserves.');
  const syms = await symbolsOf(nodes[0].url, list, blockTag);
  const idx = syms.findIndex(s => s.toLowerCase() === q.symbol.toLowerCase());
  if (idx < 0) throw new AnswerError(404, `${q.symbol} is not a reserve of Aave v3 on ${q.chain}.`, { reserves: syms.filter(Boolean) });
  const asset = list[idx];

  const data = SEL.reserveData + asset.slice(2).toLowerCase().padStart(64, '0');
  const rates = [];
  for (const n of nodes) {
    const hex = await call1(n.url, 'eth_call', [{ to: c.pool, data }, blockTag]).catch(() => null);
    if (!hex || hex.length < 2 + 64 * 3) throw new AnswerError(502, `${n.url} did not return the reserve data, so no answer is given.`);
    rates.push(BigInt('0x' + word(hex, 2)));
  }
  if (rates[0] !== rates[1]) throw new AnswerError(502, 'The two nodes returned different rates for the same block, so no answer is given.',
    { nodes: nodes.map(n => n.url), rates_ray: rates.map(String) });

  const { apy_bps, apr_bps } = apyBps(rates[0]);
  const value = {
    project: q.project, symbol: syms[idx], chain: q.chain,
    supply_apy: apy_bps,
    supply_apy_percent: Math.round(apy_bps) / 100,
    supply_apr: apr_bps,
    unit: 'basis points (1% = 100 bps)',
    asset, pool: c.pool, block, chain_id: c.id,
    liquidity_rate_ray: String(rates[0]),
    nodes_agreed: nodes.map(n => n.url),
    method: 'Aave v3 Pool.getReserveData(asset).currentLiquidityRate at a pinned block, read from two independent public RPC nodes that must agree; APY compounds per second.',
    checked_at: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return value;
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const out = await answer(Object.fromEntries(url.searchParams.entries()));
    res.setHeader('cache-control', 'public, s-maxage=60, stale-while-revalidate=120');
    res.statusCode = 200;
    res.end(JSON.stringify(out));
  } catch (e) {
    res.statusCode = e instanceof AnswerError ? e.status : 500;
    res.end(JSON.stringify({ error: e.message, ...(e.extra || {}), checked_at: new Date().toISOString() }));
  }
}

export { answer, normalise, apyBps, decodeString, decodeAddressArray, AnswerError, cache, CHAINS };
