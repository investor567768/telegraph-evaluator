// Truth source for Telegraph evaluators: attested reserves of a tokenized asset.
// Intent: ASSET_RESERVE_ATTESTATION_GENERAL (param asset; answer attested_reserve in micro-units of the
// underlying asset, plus asset, block, source).
//
// Rule: the answer is the value an auditor publishes on chain through a Chainlink Proof of Reserve feed.
//   1. Node A gives the latest block; we use the block 2 below it, so every read is pinned to one block.
//   2. Before reading, the feed's own on-chain decimals() and description() must match the feed we expect.
//   3. Node A and node B (two different public RPC providers) each return latestRoundData() at that block.
//      Round, answer and update time must be identical, or there is no answer.
//   4. If the attestation is older than the feed's heartbeat plus one hour, it is stale: no answer.
//   5. attested_reserve = answer / 10^decimals * 1,000,000 (micro-units, rounded down), as the Intent asks.
//
// Scope, stated plainly: three Ethereum feeds listed in Chainlink's public feed directory
// (TUSD Reserves, FBTC Proof of Reserves, USDW Reserves). Any other asset gets an error, never a guess.
// No API key is used anywhere.

const SEL = { latestRoundData: '0xfeaf968c', decimals: '0x313ce567', description: '0x7284e416' };
const RPC = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'];
const CHAIN_ID = 1;
const GRACE = 3600;

const FEEDS = {
  TUSD: { feed: '0xBE456fd14720C3aCCc30A2013Bffd782c9Cb75D5', decimals: 18, heartbeat: 86400, name: 'TUSD Reserves',
    names: ['TUSD', 'TRUEUSD'], reserve: 'USD', auditor: 'MooreHK', issuer: 'TrueUSD', kind: 'off-chain reserves',
    tokens: ['0x0000000000085d4780b73119b644ae5ecd22b376'] },
  FBTC: { feed: '0x75A0d3264a949C2C920d7F25Df174af1FaF73399', decimals: 8, heartbeat: 86400, name: 'FBTC Proof of Reserves',
    names: ['FBTC'], reserve: 'BTC', auditor: 'BlockSec', issuer: 'Ignition', kind: 'cross-chain reserves on the Bitcoin network',
    tokens: [] },
  USDW: { feed: '0xe2c4E28D938aA42A5c5EDD5193f7BD2a972Bf7Bf', decimals: 6, heartbeat: 43200, name: 'USDW Reserves',
    names: ['USDW'], reserve: 'USD', auditor: 'Banco Agrícola El Salvador', issuer: 'Wenia', kind: 'off-chain reserves',
    tokens: [] },
};

class AnswerError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }

const TTL = 60 * 1000;
const cache = new Map();

function normalise(params) {
  const raw = String(params.asset || params.symbol || params.token || '').trim();
  if (!raw) throw new AnswerError(400, 'asset is required, for example asset=TUSD (also FBTC or USDW, or a token or feed address).');
  const up = raw.toUpperCase();
  if (FEEDS[up]) return up;
  const low = raw.toLowerCase();
  for (const [k, f] of Object.entries(FEEDS)) {
    if (f.feed.toLowerCase() === low || f.tokens.includes(low)) return k;
  }
  throw new AnswerError(404, `No Proof of Reserve feed is covered for ${raw}. Covered: ${Object.keys(FEEDS).join(', ')}. No answer is guessed.`);
}

async function rpc(url, body) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  } catch { throw new Error(`${url} unreachable`); }
  if (!r.ok) throw new Error(`${url} HTTP ${r.status}`);
  return r.json();
}
async function call1(url, method, params) {
  const j = await rpc(url, { jsonrpc: '2.0', id: 1, method, params });
  if (!j || j.error || j.result === undefined || j.result === null) throw new Error(`${url} ${method} failed`);
  return j.result;
}

async function liveNodes() {
  const out = [];
  for (const url of RPC) {
    try {
      if (parseInt(await call1(url, 'eth_chainId', []), 16) !== CHAIN_ID) continue;
      out.push({ url, head: parseInt(await call1(url, 'eth_blockNumber', []), 16) });
    } catch { /* skip a node that is down or wrong */ }
    if (out.length === 2) break;
  }
  return out;
}

const word = (hex, i) => hex.slice(2 + 64 * i, 2 + 64 * (i + 1));
function decodeString(hex) {
  if (!hex || hex === '0x') return '';
  if (hex.length === 66) return Buffer.from(hex.slice(2), 'hex').toString('utf8').replace(/\0+$/, '');
  const len = parseInt(word(hex, 1), 16);
  return Buffer.from(hex.slice(2 + 128, 2 + 128 + len * 2), 'hex').toString('utf8');
}
function toSigned(w) { const v = BigInt('0x' + w); return v >= (1n << 255n) ? v - (1n << 256n) : v; }
function decodeRound(hex) {
  if (!hex || hex.length < 2 + 64 * 5) throw new Error('short latestRoundData answer');
  return { roundId: BigInt('0x' + word(hex, 0)), answer: toSigned(word(hex, 1)), updatedAt: Number(BigInt('0x' + word(hex, 3))) };
}
function microUnits(answer, decimals) {
  const scaled = answer * 1000000n;
  return decimals >= 0 ? scaled / (10n ** BigInt(decimals)) : scaled;
}
function wholeString(answer, decimals) {
  const s = answer.toString().padStart(decimals + 1, '0');
  const i = s.slice(0, s.length - decimals), f = s.slice(s.length - decimals).replace(/0+$/, '');
  return f ? `${i}.${f}` : i;
}

async function answer(params) {
  const key = normalise(params);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const f = FEEDS[key];

  const nodes = await liveNodes();
  if (nodes.length < 2) throw new AnswerError(502, 'Fewer than two public Ethereum nodes answered, so no answer is given. Try again shortly.');
  const block = Math.min(nodes[0].head, nodes[1].head) - 2;
  const tag = '0x' + block.toString(16);

  // The feed must be the one we expect.
  const dec = parseInt(await call1(nodes[0].url, 'eth_call', [{ to: f.feed, data: SEL.decimals }, tag]), 16);
  if (dec !== f.decimals) throw new AnswerError(502, `The feed at ${f.feed} reports ${dec} decimals, expected ${f.decimals}. No answer is given.`);
  const desc = decodeString(await call1(nodes[0].url, 'eth_call', [{ to: f.feed, data: SEL.description }, tag]));
  if (!f.names.some(n => desc.toUpperCase().includes(n))) {
    throw new AnswerError(502, `The feed at ${f.feed} describes itself as "${desc}", which does not match ${f.name}. No answer is given.`);
  }

  const rounds = [];
  for (const n of nodes) {
    const hex = await call1(n.url, 'eth_call', [{ to: f.feed, data: SEL.latestRoundData }, tag]).catch(() => null);
    if (!hex) throw new AnswerError(502, `${n.url} did not return the feed's latest round, so no answer is given.`);
    rounds.push(decodeRound(hex));
  }
  const [a, b] = rounds;
  if (a.roundId !== b.roundId || a.answer !== b.answer || a.updatedAt !== b.updatedAt) {
    throw new AnswerError(502, 'The two nodes returned different rounds for the same block, so no answer is given.', { nodes: nodes.map(n => n.url) });
  }
  if (a.answer <= 0n) throw new AnswerError(502, `The feed reports a reserve of ${a.answer}, which is not a usable attestation. No answer is given.`);

  const blk = await call1(nodes[0].url, 'eth_getBlockByNumber', [tag, false]);
  const blockTime = parseInt(blk.timestamp, 16);
  const age = blockTime - a.updatedAt;
  if (age > f.heartbeat + GRACE) {
    throw new AnswerError(502, `The latest attestation is ${Math.round(age / 3600)} hours old, more than the feed's ${f.heartbeat / 3600}-hour heartbeat, so it is stale. No answer is given.`,
      { updated_at: new Date(a.updatedAt * 1000).toISOString(), block });
  }

  const micro = microUnits(a.answer, f.decimals);
  const value = {
    asset: key,
    attested_reserve: Number(micro),
    attested_reserve_whole: wholeString(a.answer, f.decimals),
    unit: `micro-units of ${f.reserve} (1 ${f.reserve} = 1,000,000)`,
    reserve_asset: f.reserve,
    block: String(block),
    source: `Chainlink Proof of Reserve feed "${desc}" (${f.feed}) on Ethereum; auditor ${f.auditor}; issuer ${f.issuer}; ${f.kind}`,
    feed: f.feed, feed_description: desc, round_id: String(a.roundId),
    updated_at: new Date(a.updatedAt * 1000).toISOString(), age_seconds: age, heartbeat_seconds: f.heartbeat,
    nodes_agreed: nodes.map(n => n.url),
    method: 'latestRoundData() of the Chainlink Proof of Reserve feed at a pinned block, read from two independent public RPC nodes that must agree; feed decimals and description checked first; stale attestations refused.',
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

export { answer, normalise, microUnits, wholeString, decodeRound, AnswerError, cache, FEEDS, RPC };
