# Clock Check

**A scoring adapter for `SLA_COMPLIANCE`: was the promised service level really met?**

Clock Check scores answers about uptime, response times and repair times. It looks for two things: are the numbers right, and does the yes or no follow from them?

| Question | Good answer | Bad answer it should rank lower |
|---|---|---|
| 99.8% promised for 31 days, 49 minutes down. Met? | Met: 49 minutes is 99.89% uptime | Missed: 49 minutes is 99.89% uptime |

## Results

| Test, all on questions it never saw | Plain grading model | Clock Check |
|---|---|---|
| Right yes or no, one figure slightly wrong | 60 of 70 | **70 of 70** |
| Seen kinds | 86 of 90 | **89 of 90** |
| New kinds | 90 of 90 | 90 of 90 |

The plain model already handles wrong verdicts well. Clock Check adds the small slips: a right verdict that rests on a wrong figure.

*Seen kinds* are new questions of the five kinds used in training. *New kinds* (monthly limits inside a quarter, and 95th percentile response time) never appear in training.

## Where the training pairs come from

`data/make_pairs.py` makes every pair, and code works out every verdict and number. Right and wrong answers use the same sentences, so the writing style gives nothing away: the check in Telegraph's kit that guesses from words alone scores 57%, where 50% is chance. None of the evaluation questions uploaded to Anjoman is in this folder or in the training data.

## Limits

- All training questions come from templates. Real contracts are worded in more ways.
- It compares an answer with the reference answer. It cannot repair a wrong reference.
- It is not live until the network has evaluated it.

## Repeat it

```
python fix-check/evaluate.py --foundation foundation clock-check/tests/seen-kinds.jsonl clock-check/tests/new-kinds.jsonl clock-check/tests/small-slips.jsonl
python fix-check/evaluate.py --foundation foundation --adapter clock-check/adapter/SLA_COMPLIANCE.safetensors clock-check/tests/seen-kinds.jsonl clock-check/tests/new-kinds.jsonl clock-check/tests/small-slips.jsonl
```

`foundation` is the folder made by `scripts/download-foundation.sh` in telegraphprotocol/telegraph-wasm-baseline. The first line is the plain grading model. Trained with that kit on `data/train.jsonl`, settings in `training/settings.json`, rank 8, seed 42.
