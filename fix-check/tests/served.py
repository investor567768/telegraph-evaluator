"""Ask the running adapterexec server the way a Telegraph validator does, and check its replies.

  python tests/served.py --foundation foundation --package adapter/SECURITY_REVIEW.safetensors [--url http://127.0.0.1:8080/] [--pairs 15]

It sends the token lists of the first pairs in tests/unseen-code.jsonl, twice. It fails unless both replies are the same bit
for bit, the server names the right foundation, adapter and tokenizer, and at least 70% of the pairs are in the right order.
"""
import argparse, json, struct, time, urllib.request
from pathlib import Path
from Crypto.Hash import keccak
from tokenizers import Tokenizer

a = argparse.ArgumentParser(); a.add_argument('--foundation', required=True); a.add_argument('--package', required=True)
a.add_argument('--url', default='http://127.0.0.1:8080/'); a.add_argument('--pairs', type=int, default=15); a.add_argument('--file', default=str(Path(__file__).parent / 'unseen-code.jsonl')); a = a.parse_args()
T = Tokenizer.from_file(a.foundation + '/tokenizer.json'); T.no_padding(); T.no_truncation()
b = Path(a.package).read_bytes(); n = struct.unpack('<Q', b[:8])[0]; meta = json.loads(b[8:8 + n])['__metadata__']
want = {'foundation_hash': meta['foundation_hash'], 'adapter_hash': keccak.new(digest_bits=256, data=b).hexdigest(), 'tokenizer_hash': meta['tokenizer_hash']}

def tokens(q, ref, ans):
    ids = T.encode(f'### Task:\n{q[:400]}\n\n### Reference:\n{ref[:700]}\n\n### Answer:\n{ans}').ids
    return ids if len(ids) <= 512 else ids[:511] + ids[-1:]
rows = [json.loads(l) for l in open(a.file, encoding='utf-8')]
rows = rows[::max(1, len(rows) // a.pairs)][:a.pairs]  # spread over the file, so every kind of bad answer is met
batch = [{'tokens': tokens(r['prompt'], r['truth'], r[k])} for r in rows for k in ('chosen', 'rejected')]
def ask():
    t = time.time(); req = urllib.request.Request(a.url, json.dumps({'batch': batch, **want}).encode(), {'content-type': 'application/json', 'user-agent': 'fix-check-test'})
    with urllib.request.urlopen(req, timeout=1700) as r: return json.load(r), time.time() - t
one, t1 = ask(); two, t2 = ask()
bits = [x.get('score') for x in one['results']]; assert None not in bits, one['results']
val = [struct.unpack('<f', struct.pack('<I', x))[0] for x in bits]; right = sum(val[i] > val[i + 1] for i in range(0, len(val), 2))
strip = lambda h: str(h).removeprefix('0x').lower()
print(f'{len(batch)} answers scored in {t1:.0f} s, then again in {t2:.0f} s (a validator allows 30 minutes)')
print('same scores both times, bit for bit:', one['results'] == two['results'])
for k, v in want.items(): print(f'{k}: {strip(one[k])} {"matches" if strip(one[k]) == strip(v) else "DOES NOT MATCH " + v}')
print(f'pairs in the right order: {right} of {len(rows)} (70% needed)')
assert one['results'] == two['results'] and all(strip(one[k]) == strip(v) for k, v in want.items()) and right >= 0.7 * len(rows)
print('PASSED')
