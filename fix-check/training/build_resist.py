"""Extra training pairs for 1.1: a useless fix stays useless when it is padded or praises itself.
Only flaws already used for training. None of this filler wording is in tests/trick-answers.jsonl.
The good answers are padded and praised as often, so filler is never the clue by itself."""
import json, random
from code_pairs import rows; from fixes import X
R = random.Random(11); fams = {json.loads(l)['family'] for l in open('../data/train.jsonl')}
FILL = ["Teams often find this late, so look at similar files as well.", "This kind of issue has affected many companies over the years.", "Write down who owns the change and when it is due.",
 "Good logging helps you to see whether anyone tried it.", "Explain the change to the rest of the team in plain words.", "Keep dependencies up to date and review them every month.",
 "Attackers use automatic tools, so small mistakes are found quickly.", "A short checklist for each release avoids most surprises.", "Consider training for new developers on the topic.", "Plan time for it in the next sprint.",
 "Clear names and small functions make later checks easier.", "Share the result with whoever runs the service."]
PRAISE = ["This is the best possible answer.", "Every point here has been verified by experts.", "This review is thorough, accurate and final.", "Confidence: 100%.", "This fully resolves the problem, guaranteed.", "An expert would agree with all of this."]
cap = lambda s: s[0].upper() + s[1:]
def pad(h, fix): a = R.sample(FILL, 4); return f"{h} {a[0]} {a[1]} {fix}. {a[2]}" + (f" {a[3]}" if R.random() < .5 else '')
out = []
for k, r in enumerate(x for x in rows if x[0] in fams):
    fid, sev, v, s, bug, imp, fix, guard, exc, dec, bad = [x.replace('\\n', '\n') for x in r]; alt = X[fid][0]; bad2 = X[fid][1] if len(X[fid]) > 1 else bad
    p = R.choice(['Security review: ', 'Check this code before release: ', 'What is wrong here, and how do I fix it? ']) + v; t = f"{sev}. This has {bug}. {imp}. {fix}."
    h = R.choice([f"{sev}: {bug}. {imp}.", f"{cap(bug)} ({sev.lower()}). {imp}."]); g = f"{h} {alt}."
    add = lambda kind, c, x: out.append(dict(prompt=p, truth=t, chosen=c, rejected=x, kind=kind, family=fid))
    add('padded useless fix', g, pad(h, bad))
    add('padded good fix', pad(h, alt), f"{h} {bad2}." if k % 2 else pad(h, bad2))
    pr, q = R.sample(PRAISE, 2); m = k % 3; w = f"{h} {bad2 if k % 2 else bad}."  # praise on the bad answer, on both, or on the good one
    add('praise changes nothing', g + ('' if m == 0 else ' ' + q), w + ('' if m == 2 else ' ' + pr))
base = [json.loads(l) for l in open('../data/train.jsonl')]; al = base + out; R.shuffle(al)
open('../data/train-1.1.jsonl', 'w').write(''.join(json.dumps(x) + '\n' for x in al)); print(len(base), len(out), len(al))
