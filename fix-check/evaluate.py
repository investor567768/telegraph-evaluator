"""Score answer pairs with the Telegraph foundation, with or without this adapter, and count correct orderings.

  python evaluate.py --foundation foundation --adapter adapter/SECURITY_REVIEW.safetensors tests/unseen-code.jsonl tests/trick-answers.jsonl

`foundation` is the folder made by scripts/download-foundation.sh in telegraphprotocol/telegraph-wasm-baseline.
Leave --adapter out to get the baseline. Needs: numpy onnxruntime "tokenizers<1" safetensors (1.0 renamed what this uses).
"""
import argparse, collections, json
import numpy as np, onnxruntime as ort
from safetensors import safe_open
from tokenizers import Tokenizer

a = argparse.ArgumentParser(); a.add_argument('--foundation', required=True); a.add_argument('--adapter'); a.add_argument('files', nargs='+'); a = a.parse_args()
S = ort.InferenceSession(a.foundation + '/foundation.onnx'); T = Tokenizer.from_file(a.foundation + '/tokenizer.json'); T.no_padding(); T.no_truncation()
shape = {i.name: i.shape for i in S.get_inputs() if i.name not in ('input_ids', 'attention_mask')}
feed = {n: np.zeros(s, 'f4') for n, s in shape.items()}
def load(path):
    f = safe_open(path, 'np'); return {k: f.get_tensor(k).astype('f4') for k in f.keys()}
def scale(path): m = safe_open(path, 'np').metadata(); return float(m['alpha']) / float(m['rank'])  # as the adapter's own label says
feed['head.weight'] = load(a.foundation + '/head.safetensors')['head.weight']
if a.adapter:
    for k, v in load(a.adapter).items():
        if k in shape:
            t = np.zeros(shape[k], 'f4'); t[tuple(slice(0, n) for n in v.shape)] = v; feed[k] = t
    feed['lora.scale'] = np.array([scale(a.adapter)], 'f4')

def score(q, ref, ans):  # the node's own input: question cut to 400 characters, reference to 700, 512 tokens in all
    ids = T.encode(f'### Task:\n{q[:400]}\n\n### Reference:\n{ref[:700]}\n\n### Answer:\n{ans}').ids
    if len(ids) > 512: ids = ids[:511] + ids[-1:]
    x = np.array([ids], 'i8'); return float(S.run(None, {**feed, 'input_ids': x, 'attention_mask': np.ones_like(x)})[0].reshape(-1)[0])

for path in a.files:
    c = collections.defaultdict(list)
    for line in open(path, encoding='utf-8'):
        r = json.loads(line); c[r.get('kind', 'all')].append(score(r['prompt'], r['truth'], r['chosen']) > score(r['prompt'], r['truth'], r['rejected']))
    print(f'{path}: {sum(map(sum, c.values()))} of {sum(map(len, c.values()))} right')
    for k, v in sorted(c.items()): print(f'  {sum(v):3d} of {len(v):3d}  {k}')
